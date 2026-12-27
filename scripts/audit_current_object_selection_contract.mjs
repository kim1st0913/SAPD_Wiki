import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

function read(relativePath) {
  return fs.readFileSync(relativePath, "utf8");
}

function loadViewModels() {
  const context = {
    window: {
      sapdDisplay: {},
    },
    console,
  };
  vm.createContext(context);
  vm.runInContext(read("frontend/capability-browser/viewModels.js"), context, { filename: "viewModels.js" });
  assert.equal(typeof context.window.sapdViewModels?.buildCapabilityWorkspaceViewModel, "function");
  assert.equal(typeof context.window.sapdViewModels?.buildApplicationSecurityLifecycleViewModel, "function");
  assert.equal(typeof context.window.sapdViewModels?.buildDataSecurityLifecycleViewModel, "function");
  assert.equal(typeof context.window.sapdViewModels?.buildMaintenanceWorkspaceViewModel, "function");
  return context.window.sapdViewModels;
}

function createCapabilityTree() {
  return {
    categories: [
      {
        id: "cap-cat-tech",
        type: "capability_category",
        code: "T",
        title: "技术能力",
        domains: [
          {
            id: "cap-domain-pd",
            type: "capability_domain",
            code: "T-PD",
            title: "被动防御",
            capabilities: [
              {
                id: "cap-application-protection",
                type: "capability",
                code: "T-PD.AP",
                title: "应用保护",
                focuses: [
                  {
                    id: "focus-app-watermark",
                    type: "capability_focus",
                    code: "T-PD.AP-01",
                    title: "应用页面水印",
                    description: "页面水印能力",
                    scope_mappings: [],
                    process_mappings: [],
                    security_works: [],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}

function createLifecycle() {
  return {
    application_security_development: {
      processes: [
        {
          id: "lcap-pr-01",
          code: "PR.01",
          order: "PR.01",
          title: "启动与规划",
          description: "开发前规划",
          main_activities: [{ id: "act-plan", title: "规划活动" }],
          security_activities: [],
          policy_requirements: [],
          development_types: [],
          development_technical_services: [],
          development_technical_modules: [],
          technical_services: [],
          technology_modules: [],
          technical_measures: [],
        },
        {
          id: "lcap-pr-07",
          code: "PR.07",
          order: "PR.07",
          title: "发布与运营",
          description: "发布阶段",
          main_activities: [{ id: "act-release", title: "发布评审" }],
          security_activities: [{ id: "sec-release", title: "上线安全检查" }],
          policy_requirements: [],
          development_types: [],
          development_technical_services: [],
          development_technical_modules: [],
          technical_services: [],
          technology_modules: [],
          technical_measures: [],
        },
      ],
    },
    data_lifecycle: {
      processes: [
        {
          id: "lcdt-collect",
          code: "LC-DT-01",
          order: "LC-DT-01",
          title: "数据收集",
          description: "收集数据",
          scenes: [{ id: "scene-collect", title: "采集场景", description: "采集数据" }],
          technical_services: [],
          technology_modules: [],
          technical_measures: [],
          data_policy_rows: [],
        },
        {
          id: "lcdt-provide",
          code: "LC-DT-05",
          order: "LC-DT-05",
          title: "数据提供",
          description: "对外提供数据",
          scenes: [{ id: "scene-provide", title: "接口提供", description: "提供接口" }],
          technical_services: [],
          technology_modules: [],
          technical_measures: [],
          data_policy_rows: [
            {
              id: "policy-provide",
              category: "一般数据",
              sequence: "1",
              policies: [{ level: "L1", text: "提供场景策略" }],
              technical_services: [],
              module_or_measure_items: [],
            },
          ],
        },
      ],
    },
  };
}

function createMaintenanceKnowledge() {
  return {
    scope_types: [
      { id: "scope-cloud", type: "scope_type", code: "SCOPE-01", title: "云平台" },
      { id: "scope-client", type: "scope_type", code: "SCOPE-02", title: "客户端" },
    ],
    section_counts: { scopes: 2 },
  };
}

function assertMissingTarget(model, requestedId, label, grain) {
  const { selection } = model;
  assert.equal(selection.status, "target_missing");
  assert.equal(selection.requestedId, requestedId);
  assert.equal(selection.source, "explicit");
  assert.equal(selection.grain, grain);
  assert.equal(selection.id, null);
  assert.equal(selection.row, null);
  // Keep the lookup ID available for retry without exposing it in the business prompt.
  assert.equal(selection.message, `未定位到${label}，请重新选择。`);
  assert.ok(!selection.message.includes(requestedId));
  if (grain !== "capability_object") assert.equal(model.emptyState, selection.message);
}

function assertMissingStage(model, requestedId, label) {
  assertMissingTarget(model, requestedId, label, "lifecycle_stage");
  assert.equal(model.relationshipSummary.selectedProcessId, null);
  assert.equal(model.selectedProcess, null);
  assert.equal(model.selectedStage, null);
  assert.equal(model.relationRows.length, 0);
}

function runBehaviorChecks() {
  const viewModels = loadViewModels();
  const capabilityTree = createCapabilityTree();
  const lifecycle = createLifecycle();
  const maintenance = createMaintenanceKnowledge();

  const capabilityDefault = viewModels.buildCapabilityWorkspaceViewModel({
    capabilityTree,
    management: {},
    standards: {},
    selectedCapabilityId: "",
    search: "",
    relationshipFilters: {},
  });
  assert.equal(capabilityDefault.selection.status, "no_selection");
  assert.equal(capabilityDefault.selectedCapability, null);
  assert.equal(capabilityDefault.localRelationMap, null);
  for (const [id, type] of [
    ["cap-cat-tech", "capability_category"],
    ["cap-domain-pd", "capability_domain"],
    ["cap-application-protection", "capability"],
    ["focus-app-watermark", "capability_focus"],
  ]) {
    const selected = viewModels.buildCapabilityWorkspaceViewModel({
      capabilityTree, selectedCapabilityId: id, management: {}, standards: {}, relationshipFilters: {},
    });
    assert.equal(selected.selection.status, "selected");
    assert.equal(selected.selectedCapability.id, id);
    assert.equal(selected.selectedCapability.type, type);
  }
  const focus = capabilityTree.categories[0].domains[0].capabilities[0].focuses[0];
  const wrongFocus = { ...focus, id: "other-focus" };
  for (const [selected, projected] of [[wrongFocus, focus], [focus, wrongFocus]]) {
    const result = viewModels.buildCapabilityWorkspaceViewModel({
      capabilityTree, management: {}, standards: {}, selectedCapabilityId: focus.id, relationshipFilters: {},
      capabilityProjection: { data_state: "ready", selected, localRelationMapsByFocusId: { [focus.id]: { focus: projected } } },
    });
    assert.equal(result.selectedCapability.id, focus.id);
    assert.equal(result.localRelationMapSource, "viewmodel_fallback");
  }
  const duplicateTree = createCapabilityTree();
  duplicateTree.categories[0].domains[0].capabilities[0].focuses.push({ ...focus });
  const duplicate = viewModels.buildCapabilityWorkspaceViewModel({
    capabilityTree: duplicateTree, management: {}, standards: {}, selectedCapabilityId: focus.id, relationshipFilters: {},
  });
  assert.equal(duplicate.selection.status, "ambiguous");
  assert.equal(duplicate.selectedCapability, null);
  assert.equal(duplicate.localRelationMap, null);

  const capabilityMiss = viewModels.buildCapabilityWorkspaceViewModel({
    capabilityTree,
    management: {},
    standards: {},
    selectedCapabilityId: "missing-capability",
    search: "",
    relationshipFilters: {},
  });
  assertMissingTarget(capabilityMiss, "missing-capability", "安全能力对象", "capability_object");
  assert.equal(capabilityMiss.selectedCapability, null);
  assert.equal(capabilityMiss.localRelationMap, null);

  const devDefault = viewModels.buildApplicationSecurityLifecycleViewModel({
    lifecycle,
    selectedProcessId: "",
    search: "",
  });
  assert.equal(devDefault.selection.status, "default_landing");
  assert.equal(devDefault.relationshipSummary.selectedProcessId, "lcap-pr-01");

  const devMiss = viewModels.buildApplicationSecurityLifecycleViewModel({
    lifecycle,
    selectedProcessId: "missing-pr",
    search: "",
  });
  assertMissingStage(devMiss, "missing-pr", "LC-AP 阶段");
  assert.equal(devMiss.activityPolicyRows.length, 0);

  const dataSearchPreview = viewModels.buildDataSecurityLifecycleViewModel({
    lifecycle,
    selectedProcessId: "lcdt-provide",
    search: "提供",
    selectionSource: "page_search",
  });
  assert.equal(dataSearchPreview.selection.status, "search_preview");
  assert.equal(dataSearchPreview.relationshipSummary.selectedProcessId, "lcdt-provide");
  assert.match(dataSearchPreview.selectedStage.title, /数据提供/);

  const dataMiss = viewModels.buildDataSecurityLifecycleViewModel({
    lifecycle,
    selectedProcessId: "missing-dt",
    search: "",
  });
  assertMissingStage(dataMiss, "missing-dt", "LC-DT 数据过程");

  // A valid display code plus a single search hit still does not identify the requested stage.
  for (const [build, code, search, label] of [
    [viewModels.buildApplicationSecurityLifecycleViewModel, "PR.07", "发布", "LC-AP 阶段"],
    [viewModels.buildDataSecurityLifecycleViewModel, "LC-DT-05", "提供", "LC-DT 数据过程"],
  ]) {
    const missing = build({ lifecycle, selectedProcessId: code, search });
    assert.equal(missing.navigationTree.length, 1);
    assertMissingStage(missing, code, label);
  }

  const maintenanceDefault = viewModels.buildMaintenanceWorkspaceViewModel({
    capabilityTree,
    management: maintenance,
    section: "scopes",
    selectedId: "",
    search: "",
  });
  assert.equal(maintenanceDefault.selection.status, "no_selection");
  assert.equal(maintenanceDefault.selectedId, null);
  const selectedScope = viewModels.buildMaintenanceWorkspaceViewModel({
    capabilityTree, management: maintenance, section: "scopes", selectedId: "scope-client", search: "",
  });
  assert.equal(selectedScope.selection.status, "selected");
  assert.equal(selectedScope.selectedId, "scope-client");

  const maintenanceMiss = viewModels.buildMaintenanceWorkspaceViewModel({
    capabilityTree,
    management: maintenance,
    section: "scopes",
    selectedId: "missing-scope",
    search: "",
  });
  assertMissingTarget(maintenanceMiss, "missing-scope", "知识库对象", "maintenance_object");
  assert.equal(maintenanceMiss.selectedId, null);
  assert.equal(maintenanceMiss.detailPanel, null);
  const codeOnly = viewModels.buildMaintenanceWorkspaceViewModel({
    capabilityTree, management: maintenance, section: "scopes", selectedId: "SCOPE-02", search: "客户端",
  });
  assert.equal(codeOnly.rows.length, 1);
  assert.equal(codeOnly.rows[0].id, "scope-client");
  assertMissingTarget(codeOnly, "SCOPE-02", "知识库对象", "maintenance_object");
  assert.equal(codeOnly.selectedId, null);
  assert.equal(codeOnly.detailPanel, null);
}

function runStaticChecks() {
  const appSource = read("frontend/capability-browser/app.js");
  const viewModelsSource = read("frontend/capability-browser/viewModels.js");
  const focusOverviewSource = read("frontend/capability-browser/components/FocusOverview.js");
  const lifecycleComponentSource = read("frontend/capability-browser/components/ApplicationSecurityLifecycle.js");

  assert.match(viewModelsSource, /function resolveCurrentObjectSelection/);
  assert.match(viewModelsSource, /status: "target_missing"/);
  assert.match(viewModelsSource, /status: "default_landing"/);
  assert.match(viewModelsSource, /status: selectionSource === "page_search" \? "search_preview" : "selected"/);

  assert(!focusOverviewSource.includes("focusOverview.current || rows[0]"), "FocusOverview must not infer current focus from rows[0].");
  assert(!lifecycleComponentSource.includes("relationRows[0]?.stageId"), "Lifecycle relation table must not infer selected stage from the first relation row.");
  assert(!viewModelsSource.includes("selectedRow = selectableRows.find((row) => row.id === selectedId) || selectableRows[0]"), "Maintenance selection must not fall back to selectableRows[0] for explicit targets.");
  assert(!appSource.includes("state.selectedDevProcessId = matchedStages[0].id"), "LC-AP page search must not persist the first search match as business selection.");
  assert(!appSource.includes("state.selectedDataProcessId = matchedStages[0].id"), "LC-DT page search must not persist the first search match as business selection.");
  assert(!appSource.includes("state.selectedContentId = rows[0]?.id || null"), "Content view must not overwrite explicit missing content target with rows[0].");
  assert(!viewModelsSource.includes('"应用页面水印"') || viewModelsSource.includes("title: \"应用页面水印\"") === false, "Search aliases must not special-case 应用页面水印 in viewModels.");
}

runBehaviorChecks();
runStaticChecks();

console.log("current object selection contract ok");
