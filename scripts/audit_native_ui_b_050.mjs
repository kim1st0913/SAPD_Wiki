// B-group design checks, no real user data, browser or listening server.
// Usage: node scripts/audit_native_ui_b_050.mjs [path-to-r3.1]
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.resolve(process.argv[2] || path.join(project, "artifacts/sapd-native-ui-20261221/r3.1"));
const read = name => fs.readFileSync(path.join(root, name), "utf8");
const hash = data => createHash("sha256").update(data).digest("hex");
const html = read("SAPD-Wiki.html");
assert.match(html, /connect-src 'none'/);
assert.match(html, /resources\/inspection.css/);
assert.match(html, /resources\/assessment.css/);
const manifest = JSON.parse(read("checks/resources.json"));
for (const [name, entry] of Object.entries(manifest)) {
  assert.equal(hash(read(`resources/${name}`)), entry.sha256, name);
}
const ctx = vm.createContext({
  URL, URLSearchParams, Blob, Response, DecompressionStream, atob, AbortController,
  setTimeout, clearTimeout, structuredClone, console,
  document: { addEventListener(){}, querySelector(){return null}, getElementById(){return null} },
  location: new URL("file:///SAPD-Wiki.html"), addEventListener(){}, requestAnimationFrame(){},
});
ctx.window = ctx;
const run = (code, filename) => vm.runInContext(code, ctx, {filename});
for (const name of ["pages", "offline", "dataClient", "displayLabels", "viewModels",
                    "components/AppShell","components/DimensionTree","components/FocusScopeServiceMatrix",
                    "components/FocusManagementMapping","components/MaintenanceDetailPanel",
                    "components/TechnicalServiceMaintenanceTable","components/StandardFrameworkTable"]) {
  const script = `resources/${name}.js`;
  run(read(script), script);
}
run(read("components/CapabilityLocalRelationMap.js"), "components/CapabilityLocalRelationMap.js");
const {sapdDataClient:api,sapdViewModels:models,sapdComponents:components} = ctx;
const tree = (await api.getCapabilityTree()).data;
const services = (await api.getMaintenanceSection("services")).data;
const framework = (await api.getStandardFramework("mlps-level-3")).data;
const workspace = (await api.getMaturityWorkspace()).data;
const strip = value => value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const business = html => assert.doesNotMatch(strip(html),/来源证据|导入批次|源工作表|来源行号|source_ref|raw_sheet|\.xlsx\b|ETL|预览版|模拟材料|待补充定义|后端/);
const unique = (rows, check) => {
  const hits=rows.filter(check);
  assert.equal(hits.length,1);
  return hits.pop();
};
const nav = models.buildCapabilityWorkspaceViewModel({capabilityTree:tree}).navigationTree;
assert.equal(nav.length,136);
const selected = unique(nav, row=>row.code==="T-AS.AD-02");
const projection = (await api.getCapabilityWorkspaceView({objectType:"capability_focus",objectId:selected.id})).data;
assert.equal(projection.selected.id,selected.id);
const view = models.buildCapabilityWorkspaceViewModel({capabilityTree:tree,capabilityProjection:projection,selectedCapabilityId:selected.id});
assert.equal(view.selectedCapability.id,selected.id);
assert.equal(view.localRelationMap.focus.id,selected.id);
const treeHTML = components.DimensionTree.render({navigationTree:nav,selectedCapabilityId:selected.id,expandedIds:nav.map(row=>row.id)});
for(const code of ["T-AS.AD-01","T-AS.AD-02","T-AS.AD-03"]) {
  const row = unique(nav, item=>item.code===code);
  assert.ok(treeHTML.includes(`data-capability-id="${row.id}"`) && treeHTML.includes(`>${code}<`) && treeHTML.includes(`>${row.title}<`));
}
const map = activeTab => components.CapabilityLocalRelationMap.render({...view,activeTab});
const mgmt=map("management");
const tech=map("technical");
const standards=map("standard");
for (const page of [treeHTML,mgmt,tech,standards]) business(page);
assert.equal((mgmt.match(/<th>/g)||[]).length,4);
assert.match(mgmt,/9 项职能/);
for (const row of view.managementMappingRows) {
  for (const key of ["securityWorks","stakeholders","processGroups","processReferences","activities"]) {
    for(const entry of row[key]||[]) assert.ok(mgmt.includes(components.utils.escapeHtml(components.utils.titleOf(entry))), key);
  }
}
assert.match(standards,/28 个控制项/);
const maintenance = (selectedId, search="") => models.buildMaintenanceWorkspaceViewModel({
  capabilityTree:tree, maintenance:services, section:"services",selectedId,search,
});
const all = maintenance();
assert.equal(all.rows.length,160);
assert.equal(all.detailPanel,null);
const redundancy=unique(all.rows,r=>r.code==="I-AP&T-AS.AD-02");
const architecture=unique(all.rows,r=>r.title==="应用架构管控");
assert.ok(tech.includes(`data-shell-service-id="${redundancy.id}"`));

// Use the shipped transition code. Stub the unrelated shell surfaces, keeping
// both activateRoute and setActiveView so a second reset cannot go unnoticed.
const application=read("resources/app.js");
const body=(from,to)=>{
  const start=application.indexOf("function "+from+"(");
  const end=application.indexOf("function "+to+"(",start);
  assert.ok(start>=0 && end>start);
  return application.slice(start,end);
};
const capabilityRoute="/capability-mapping";
const serviceRoute="/knowledge/technical-services";
const nothing=()=>{};
const routeTest=vm.createContext({
  state:{},shellDashboard:{},window:{sapdComponents:components},
  document:{body:{dataset:{}},querySelectorAll:()=>[]},
  $:()=>null,
  resolveRouteTarget:route=>({route,view:route===capabilityRoute?"capabilities":"maintenance"}),
  deferIssueNavigation:()=>false,hideAnnotationTooltip:nothing,rememberShellVisit:nothing,resetAnnotationInteraction:nothing,
  resetTransientContentOverlaysForRouteChange:nothing,applyRouteTarget:nothing,restoreScopedSearch:nothing,
  renderActiveView:nothing,syncSearchInputs:nothing,setupResizableWorkspaces:nothing,
  applyCapabilityCatalogState:nothing,ensureRoutePackages:nothing,updateApplicationShellChrome:nothing,
  persistWorkspaceState:nothing,browserRouteForTarget:target=>target.route,syncBrowserRoute:nothing,
  normalizeAppRoute:route=>route,expandCapabilityAncestors:id=>assert.equal(id,selected.id),
});
vm.runInContext([body("captureFocusReturn","syncShellShortcuts"),body("activateRoute","restoreRouteFromLocation"),
  body("setActiveView","selectCapabilityFromRow")].join("\n"),routeTest);
const serviceTarget={closest:selector=>selector==="#detail",dataset:{shellServiceId:redundancy.id}};
for(const options of [{returnToFocus:true},{fromBrowser:true},{topLevel:true}]){
  routeTest.state={activeRoute:capabilityRoute,activeView:"capabilities",activeUserTarget:selected,
    selectedCapabilityId:selected.id,activeCapabilityRelationTab:"technical"};
  assert.equal(routeTest.captureFocusReturn({...serviceTarget,closest:()=>false}),null);
  assert.equal(routeTest.captureFocusReturn({...serviceTarget,dataset:{capabilityRelationFocusId:"unrelated"}}),null);
  const origin=routeTest.captureFocusReturn(serviceTarget);
  assert.equal(origin.serviceId,redundancy.id);
  routeTest.activateRoute(serviceRoute,{serviceOrigin:origin});
  routeTest.state.selectedCapabilityId=null;
  routeTest.state.activeCapabilityRelationTab="overview";
  routeTest.activateRoute(capabilityRoute,options);
  assert.equal(routeTest.state.selectedCapabilityId,options.topLevel?null:selected.id);
  assert.equal(routeTest.state.activeCapabilityRelationTab,options.topLevel?"overview":"technical");
  assert.equal(routeTest.shellDashboard.serviceOrigin,null);
}
assert.equal(components.AppShell.directoryPaneMetrics.defaultWidth,276);
assert.doesNotMatch(read("resources/styles.css"),/\.app-shell-integrated \.capability-workspace\s*\{[^{}]*grid-template-columns:[^{};]*!important/);
const detail = selection => components.MaintenanceDetailPanel.render({detailPanel:selection.detailPanel});
for (const current of [redundancy,architecture]) {
  const selection=maintenance(current.id);
  assert.equal(selection.selectedId,current.id);
  const serviceHTML=detail(selection);
  business(serviceHTML);
  assert.ok(serviceHTML.includes(`>${current.title}<`));
  assert.doesNotMatch(serviceHTML,/source-entity-desc/);
  assert.equal(serviceHTML.includes("应用冗余"),current===redundancy);
}
const search=maintenance(redundancy.id,"应用冗余");
assert.equal(search.selectedId,redundancy.id);
assert.equal(maintenance(redundancy.id,"不存在的业务测试对象").detailPanel,null);
assert.equal(maintenance("missing-object-id").detailPanel,null);
const mlps = selectedId => models.buildMaintenanceWorkspaceViewModel({
  standards:{frameworks:[framework]}, section:"standards", standardFrameworkId:framework.id, selectedId,
});
const control=unique(mlps().rows, row=>String(row.values["等保三级控制要求"]).includes("8.1.2.1网络架构"));
const standardHTML=detail(mlps(control.id));
business(standardHTML);
assert.match(standardHTML,/8\.1\.2\.1网络架构/);
assert.match(standardHTML,/硬件冗余/);
assert.equal(mlps("missing-control-id").detailPanel,null);

// Call the renderer's private pure functions in the VM only. Nothing is added
// to the packaged app, and these assertions do not claim browser acceptance.
const assessmentFile = "resources/components/MaturityAssessmentWorkbench.js";
run(read(assessmentFile).replace("  components.MaturityAssessmentWorkbench = {",
  "  window.auditAssessment = { model, hydrateWorkspace, renderProjectList, renderProject, activeDetail, syncMaturityShellHeader };\n  components.MaturityAssessmentWorkbench = {"), assessmentFile);
const a=ctx.auditAssessment;
a.model.workspace=workspace;
a.hydrateWorkspace(workspace);
assert.deepEqual(Object.keys(a.model.details).sort(),["demo-project-001","demo-project-002"]);
const listing=a.renderProjectList();
business(listing);
assert.equal((listing.match(/data-maturity-list-filter=/g)||[]).length,3);
assert.equal((listing.match(/只读示例/g)||[]).length,2);
assert.doesNotMatch(listing,/request-project-delete/);
for(const item of workspace.projects){
  assert.ok(item.fixedExample && item.readOnly);
  const tab=item.status==="completed"?"results":"scoring";
  assert.ok(listing.includes(`data-project-id="${item.id}" data-project-tab="${tab}"`));
  a.model.route=`\/workbench/maturity/${item.id}`;
  a.model.activeTab=tab;
  const active=a.activeDetail();
  assert.equal(active.project.id,item.id);
  const page=a.renderProject(active);
  assert.ok(page.includes(`data-maturity-tab="${tab}"`));
  if(tab==="results"){
    const summary=active.result.summary;
    assert.ok(page.includes(summary.currentLevel) && page.includes(summary.targetIndex.toFixed(2)));
    assert.match(page,/data-maturity-capability-radar/);
    assert.match(page,/data-maturity-result-radar/);
    business(page);
  } else assert.match(page,/data-maturity-v3-scoring/);
}
a.model.route="/workbench/maturity/unknown-id";
assert.equal(a.activeDetail(),null);
a.model.listStatus="completed";
const completed=a.renderProjectList();
assert.match(completed,/查看结果/);
assert.doesNotMatch(completed,/查看评分/);
assert.deepEqual(Array.from(ctx.offlineMissing),[]);
assert.equal((await ctx.fetch("/api/v1/maturity/workspace",{method:"POST"})).status,405);
let slides=0;
if(fs.existsSync(path.join(root,"SAPD-Wiki-Review.html"))){
  const gallery=read("SAPD-Wiki-Review.html");
  const listeners={}, controls={"#pick":{},"#prev":{},"#next":{}};
  const images=Array.from(gallery.matchAll(/<img id="([^"]+)"/g), row=>({
    id:row[1],classList:{remove:nothing,toggle:nothing}
  }));
  slides=images.length;
  assert.equal(slides,34);
  const location=new URL("file:///SAPD-Wiki-Review.html");
  vm.runInNewContext(gallery.match(/<script>([\s\S]+?)<\/script>/)[1],{
    document:{querySelector:key=>controls[key],images},location,
    addEventListener:(event,handler)=>listeners[event]=handler,window:{scrollTo:nothing},
  });
  for(const item of images){
    assert.deepEqual(images.filter(image=>!image.hidden).map(image=>image.id),[item.id]);
    controls["#next"].onclick();
    listeners.hashchange();
  }
  assert.equal(controls["#pick"].selectedIndex,0);
  listeners.keydown({key:"ArrowLeft"});
  listeners.hashchange();
  assert.equal(controls["#pick"].selectedIndex,slides-1);
  for(const link of read("README.md").matchAll(/SAPD-Wiki-Review\.html#([\w-]+)/g))
    assert.ok(images.some(image=>image.id===link[1]),link[1]);
}
console.log(JSON.stringify({status:"PASS",scope:"Offline dataClient, renderer and navigation VM checks only",entry:hash(html),
  resources:Object.keys(manifest).length, tree:nav.length, focus:selected.code, services:all.rows.length,
  service:redundancy.code,control:control.id,fixedProjects:workspace.projects.length,slides,realUserWrites:0},null,2));
