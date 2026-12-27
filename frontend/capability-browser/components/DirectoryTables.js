(function () {
  "use strict";
  const components = (window.sapdComponents = window.sapdComponents || {});
  const { escapeHtml, list } = components.utils;
  let currentTable = null;
  let sizeObserver;
  let activeGroup = "";
  let serviceSearch = "";

  // Keep the view model's order, including repeated names in different process domains.
  function groupHeaders(rows, section) {
    const processes = section === "processes";
    const headers = new Map();
    let first = 0;
    while (first < rows.length) {
      const row = rows[first];
      const name = processes ? row.processGroup : row.scenario;
      let end = first + 1;
      while (end < rows.length && (processes
        ? rows[end].domain === row.domain && rows[end].processGroup === name
        : rows[end].scenario === name)) end++;
      headers.set(first, `<tr class="r4-table-group"><td colspan="${processes ? 3 : 5}">
        <div class="r4-group-title">
          <strong>${escapeHtml(name || "待补充")}</strong><span class="r4-group-count">${end - first}</span>
          ${processes && row.domain ? `<span class="r4-domain">${escapeHtml(row.domain)}</span>` : ""}
        </div>
      </td></tr>`);
      first = end;
    }
    return headers;
  }

  function observeSize(element, update) {
    update();
    if (window.ResizeObserver) {
      sizeObserver = new window.ResizeObserver(update);
      sizeObserver.observe(element);
    }
  }

  function enhanceScopes(table, detailId) {
    if (!detailId) return;
    const title = table.querySelector("thead th:nth-child(5)");
    for (const label of document.querySelectorAll("#sourceDetail .r3-facts dt")) {
      if (label.textContent.trim() === "关联安全技术服务") {
        label.textContent = title.textContent;
        label.title = title.title;
      }
    }
    const selected = [...table.querySelectorAll("tr.active[data-maintenance-id]")]
      .find(row => row.dataset.maintenanceId === detailId);
    if (!selected) return;
    window.requestAnimationFrame(() => {
      if (!selected.isConnected || !selected.getClientRects().length) return;
      const rect = selected.getBoundingClientRect();
      const pane = selected.closest(".maintenance-table-scroll");
      if (pane && (rect.bottom > pane.getBoundingClientRect().bottom || rect.top < table.tHead.getBoundingClientRect().bottom)) {
        selected.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      }
    });
  }

  function bindSystems(table) {
    // Dispatch through the original trigger so the Issue guard and return target stay intact.
    const triggers = new Map();
    for (const row of table.querySelectorAll("tr[data-maintenance-id]")) {
      const id = row.dataset.maintenanceId;
      const trigger = row.querySelector("button[data-maintenance-detail]");
      if (!id || trigger?.dataset.maintenanceDetail !== id) continue;
      triggers.set(id, triggers.has(id) ? null : trigger);
    }
    table.closest(".application-system-directory-scroll").addEventListener("click", event => {
      const button = event.target.closest("button[data-r4-system-id]");
      if (!button) return;
      event.stopPropagation();
      triggers.get(button.dataset.r4SystemId)?.click();
    });
  }

  function serviceOptions(table, model) {
    const groups = new Map(list(model.serviceScopeGroups).map(group => [String(group.id), group]));
    const allServices = { key: "", name: "全部", count: list(model.rows).length };
    const options = [allServices];
    const children = new Map();
    for (const row of table.querySelectorAll("tr[data-standard-parent]")) {
      const key = row.dataset.standardParent;
      if (!children.has(key)) children.set(key, []);
      children.get(key).push(row);
    }
    for (const head of table.querySelectorAll(".service-scope-table-group[data-service-group-id]")) {
      const group = groups.get(head.dataset.serviceGroupId);
      if (!group) continue;
      const key = head.dataset.standardGroup;
      options.push({
        key, head, rows: children.get(key) || [], code: head.dataset.serviceScopeCode,
        name: group.label || "待补充作用域", count: list(group.rows).length,
      });
    }
    return options;
  }

  function bindServices(root, table, model, { detailId, changeServiceScope }) {
    const leading = root.querySelector(".source-local-toolbar-leading");
    const options = serviceOptions(table, model);
    if (!leading || options.length < 2) return;
    const end = root.querySelector(".maintenance-table-endcap");
    const originalEnd = end?.textContent;
    const strip = document.createElement("div");
    strip.className = "r4-scope-filter";
    strip.setAttribute("role", "group");
    strip.setAttribute("aria-label", "按作用域筛选安全技术服务");
    const chooser = document.createElement("select");
    chooser.className = "r4-scope-select";
    chooser.setAttribute("aria-label", "按作用域分组筛选服务");

    function select(option, interactive) {
      if (interactive && (detailId || model.selectedId) && option.key !== activeGroup) {
        // Keep the old selection until the shell accepts the change, including any pending draft.
        chooser.value = activeGroup;
        changeServiceScope(() => {
          activeGroup = option.key;
          window.requestAnimationFrame(() => {
            const next = document.getElementById("sourceList")?.querySelector(".r4-scope-select");
            if (next?.value === option.key) next.focus({ preventScroll: true });
          });
        });
        return;
      }
      activeGroup = option.key;
      chooser.value = option.key;
      chooser.title = option.title;
      chooser.classList.toggle("has-choice", !!option.key);
      for (const item of options) {
        item.tab?.setAttribute("aria-pressed", String(item === option));
        if (!item.head) continue;
        const exclude = !!activeGroup && item !== option;
        item.head.classList.toggle("r4-filter-out", exclude);
        for (const row of item.rows) row.classList.toggle("r4-filter-out", exclude);
      }
      if (end) end.textContent = activeGroup ? option.title : originalEnd;
      option.head?.querySelector('.standard-group-toggle[aria-expanded="false"]')?.click();
      if (interactive) table.closest(".maintenance-table-scroll").scrollTop = 0;
    }

    for (const item of options) {
      const prefix = item.code ? "本域分组 " : item.key ? "本组 " : "";
      item.title = `${item.name} · ${prefix}${item.count} 项服务`;
      const label = item.key ? `${item.name} · ${item.code ? prefix : ""}${item.count} 项` : "全部作用域";
      chooser.add(new Option(label, item.key));
      if (item.key && !item.code) continue;
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = "r4-scope-tab";
      tab.title = item.title;
      tab.setAttribute("aria-label", item.title);
      const count = document.createElement("span");
      count.textContent = item.count;
      tab.append(item.code || item.name, count);
      tab.addEventListener("click", () => select(item, true));
      strip.append(tab);
      item.tab = tab;
    }
    chooser.addEventListener("change", () => select(options[chooser.selectedIndex], true));
    strip.append(chooser);
    leading.replaceChildren(strip);
    const activeId = detailId || model.selectedId;
    const active = options.find(item => item.key === activeGroup &&
      (!activeId || item.rows?.some(row => row.dataset.maintenanceId === activeId)));
    select(active || options[0], false);

    // Page search spans the whole service catalogue. Do not leave a hit behind a filter.
    function clearFilter() {
      if (activeGroup) select(options[0], false);
    }
    for (const step of root.querySelectorAll("[data-page-search-step]")) {
      step.addEventListener("click", clearFilter, true);
    }
    root.querySelector("#sourceSearchInput")?.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.isComposing) clearFilter();
    }, true);

    observeSize(leading, () => {
      if (!strip.isConnected) return;
      const focusedTab = strip.contains(document.activeElement) && document.activeElement !== chooser;
      strip.classList.remove("is-compact");
      if (strip.scrollWidth > strip.clientWidth) {
        strip.classList.add("is-compact");
        if (focusedTab) chooser.focus({ preventScroll: true });
      }
    });
  }

  function refresh(model, options = {}) {
    const root = document.getElementById("sourceList");
    const table = root?.querySelector("table:is(.scope-maintenance-table:not(.scope-subclass-table), .technical-service-maintenance-table, .process-maintenance-table, .application-system-directory-table)");
    if (model.section !== "services" || serviceSearch !== options.search) activeGroup = "";
    serviceSearch = model.section === "services" ? options.search : "";
    if (currentTable === table) return;
    currentTable = table;
    sizeObserver?.disconnect();
    sizeObserver = null;
    if (!table) return;
    const input = root.querySelector("#sourceSearchInput");
    if (input && (model.section === "scopes" || model.section === "services")) {
      if (!input.title) input.title = input.placeholder;
      input.placeholder = model.section === "scopes" ? "搜索作用域" : "搜索服务";
    }
    if (model.section === "scopes") enhanceScopes(table, options.detailId);
    if (model.section === "processes") observeSize(table.tHead, () => {
      table.style.setProperty("--r4-head-height", table.tHead.offsetHeight + "px");
    });
    if (model.section === "application-systems") bindSystems(table);
    if (model.section === "services") bindServices(root, table, model, options);
  }

  // Marker refresh briefly removes the active attribute. Only the old fields
  // represented by a shared group heading may regain that attribute while hidden.
  function groupedField(anchor) {
    const cell = anchor?.closest?.("td");
    const row = cell?.closest?.("tr[data-maintenance-id]");
    if (!row || row.hidden) return null;
    return cell.matches([
      ".scope-maintenance-table:not(.scope-subclass-table) tr > td:nth-child(3)",
      ".process-maintenance-table tr > td:nth-child(-n+2)",
      ".security-work-table tr > td:first-child",
    ].join(",")) ? anchor : null;
  }

  components.DirectoryTables = { groupHeaders, groupedField, refresh };
})();
