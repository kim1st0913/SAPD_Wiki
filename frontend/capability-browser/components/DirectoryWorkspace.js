(function () {
  "use strict";
  const components = window.sapdComponents;
  const installed = new WeakSet();

  // Delegate to the original control. Its object ID and the Issue navigation
  // guard remain authoritative even when an inspector causes a full repaint.
  function detailButton(row) {
    return Array.from(row.querySelectorAll("button[data-maintenance-detail]"))
      .find(button => button.dataset.maintenanceDetail === row.dataset.maintenanceId && !button.disabled);
  }

  function openRow(event) {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (event.target.closest("a, button, input, textarea, select, summary, [role=button], [contenteditable=true], [data-r4-index]")) return;
    const row = event.target.closest("tr.r4-click");
    if (!row || (event.type === "keydown" && (row !== event.target || event.repeat))) return;
    if (event.type === "click" && window.getSelection()?.isCollapsed === false) return;
    const trigger = detailButton(row);
    if (!trigger) return;
    event.preventDefault();
    event.stopPropagation();
    trigger.click();
  }

  function installList(list) {
    if (installed.has(list)) return;
    installed.add(list);
    list.addEventListener("click", openRow, true);
    list.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") openRow(event);
    }, true);
  }

  function prepareRows(list) {
    for (const row of list.querySelectorAll("tr[data-maintenance-id]:not([data-r4-index])")) {
      const trigger = detailButton(row);
      if (!trigger) continue;
      row.classList.add("r4-click");
      // Retain named service buttons, counts and independently navigable links.
      if (trigger.classList.contains("maintenance-count-bubble") && trigger.textContent.trim() === "详情") {
        row.tabIndex = 0;
        trigger.classList.add("r4-trigger");
        trigger.tabIndex = -1;
        row.setAttribute("aria-controls", "sourceDetailPane");
      }
    }
  }

  function prepareSearch(list, section) {
    const input = list.querySelector("#sourceSearchInput");
    if (!input) return;
    input.title ||= input.placeholder;
    if (section === "standards") input.placeholder = "查找条款或编码";
    else if (section === "capability-directory") input.placeholder = "搜索能力、关注点或编码";
    else if (input.placeholder.length > 13) input.placeholder = "在当前清单中搜索";
    const icon = list.querySelector(".source-local-search-toolbar .capability-search-icon");
    if (icon) icon.innerHTML = '<svg width="15" height="15" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="7.5" cy="7.5" r="5.3"/><path d="m11.6 11.6 4.2 4.2"/></svg>';
  }

  function refresh(viewModel) {
    const list = document.getElementById("sourceList");
    if (!list) return;
    installList(list);
    prepareRows(list);
    prepareSearch(list, viewModel.section);
    const route = state.activeRoute;
    const table = list.querySelector("table");
    const scope = viewModel.section === "services";
    function changeGroup(apply) {
      navigateWithIssueGuard(() => {
        if (state.activeView !== "maintenance" || state.activeRoute !== route || !table?.isConnected) return;
        apply();
        state.selectedMaintenanceId = null;
        if (scope) shellDashboard.pendingServiceId = null;
        // renderMaintenance closes the inspector and rebuilds the Issue target for this page.
        renderMaintenance();
      }, scope ? "作用域筛选" : "切换分组");
    }
    components.DirectoryGroups.refresh(viewModel, { changeGroup });
    components.DirectoryTables.refresh(viewModel, {
      detailId: state.maintenanceDetail?.id,
      search: state.search,
      changeServiceScope: changeGroup,
    });
    components.ReferenceTables.refresh();
  }

  components.DirectoryWorkspace = { refresh };
})();
