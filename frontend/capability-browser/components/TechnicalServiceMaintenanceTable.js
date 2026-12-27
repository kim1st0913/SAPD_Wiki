(function () {
  const components = (window.sapdComponents = window.sapdComponents || {});
  const utils = components.utils;
  const display = window.sapdDisplay || {};
  const TABLE_STATE_KEY = "sapd:technical-service-maintenance-table:v5";
  let pendingScrollRestore = true;
  let scrollSaveTimer = 0;

  function displayValue(value, empty = "待补充") {
    if (value == null || value === "") return empty;
    if (typeof value === "number" && Number.isNaN(value)) return empty;
    const raw = typeof value === "object" ? utils.codeTitleOf(value, empty) : value;
    const normalized = utils.text(raw).trim();
    return normalized && normalized !== "[object Object]" ? normalized : empty;
  }

  function annotationAttrs(value) {
    return display.annotationValueAttrs?.(utils, value) || "";
  }

  function ownershipParts(item) {
    const raw = displayValue(item, "待补充安全能力 / 关注点");
    const parts = raw.split(/\s+\/\s+/).map((part) => part.trim()).filter(Boolean);
    return {
      raw,
      capability: parts[0] || raw,
      focus: parts.slice(1).join(" / "),
    };
  }

  function ownershipList(items, empty = "待补充安全能力 / 关注点") {
    const rows = utils.list(items).filter(Boolean);
    if (!rows.length) return `<span class="empty-inline">${utils.escapeHtml(empty)}</span>`;
    return `<div class="service-ownership-list">
      ${rows
        .map((item) => {
          const parts = ownershipParts(item);
          return `
            <div class="service-ownership-path"${annotationAttrs(parts.raw)}>
              <span class="service-ownership-line">
                <em>安全能力</em>
                <strong>${utils.escapeHtml(parts.capability)}</strong>
              </span>
              ${
                parts.focus
                  ? `<span class="service-ownership-line">
                      <em>关注点</em>
                      <strong>${utils.escapeHtml(parts.focus)}</strong>
                    </span>`
                  : ""
              }
            </div>
          `;
        })
        .join("")}
    </div>`;
  }

  function environmentItemsForRow(row = {}) {
    const pairs = utils.list(row.environmentObjectPairs);
    if (pairs.length) return pairs;
    return [...utils.list(row.linkedEnvironments), ...utils.list(row.environmentNames), ...utils.list(row.environmentObjectNames)];
  }

  function readTableState() {
    try {
      return JSON.parse(window.localStorage?.getItem(TABLE_STATE_KEY) || "{}") || {};
    } catch (error) {
      return {};
    }
  }

  function writeTableState(nextState) {
    try {
      const state = { ...readTableState(), ...nextState, updatedAt: Date.now() };
      window.localStorage?.setItem(TABLE_STATE_KEY, JSON.stringify(state));
    } catch (error) {
      // localStorage may be unavailable in private or restricted contexts.
    }
  }

  function expandedGroupState() {
    const groups = readTableState().expandedGroups;
    return {
      expandedGroups: new Set(Array.isArray(groups) ? groups.filter(Boolean) : []),
      hasSavedExpandedGroups: Array.isArray(groups),
    };
  }

  function shouldExpandGroups(search) {
    return Boolean(utils.text(search).trim());
  }

  function groupId(value) {
    return utils
      .text(value)
      .trim()
      .replace(/[^\w\u4e00-\u9fa5-]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  // Keep the original copy value, kind prefix and ordering used by saved field anchors.
  function relationValue(item, tone, collapsed) {
    const kind = utils.text(item.objectKind || item.kind).trim();
    const showKind = tone === "modules" && display.inferredKindKey?.(item, kind) !== "security_technical_service";
    const full = display.itemText?.(utils, item) || displayValue(item);
    const copy = [showKind && kind, full].filter(Boolean).join(" | ");
    const attrs = collapsed ? ' hidden data-annotation-collapsed="true"' : "";
    if (showKind && display.technicalChipContent) {
      const type = display.inferredKindKey(item, kind);
      const chip = display.chipClass(display.label(type, kind));
      const content = display.technicalChipContent(utils, item, { kind, value: utils.titleOf(item) });
      return `<span class="relation-chip ${chip}"${attrs} title="${utils.escapeHtml(copy)}"${annotationAttrs(copy)}>${content}</span>`;
    }
    return `<span${attrs} title="${utils.escapeHtml(copy)}"${annotationAttrs(copy)}>${utils.escapeHtml(collapsed ? copy : utils.titleOf(item))}</span>`;
  }

  function relationSummary(row, items, tone) {
    const values = utils.list(items).filter(Boolean);
    if (!values.length) return '<span class="r3-none" aria-label="暂无关联">—</span>';
    if (!row.id) return values.map((item) => `<div class="r3-links ${tone}">${relationValue(item, tone, false)}</div>`).join("");
    const more = values.length - 1;
    return `
      <div class="r3-links ${tone}">
        ${relationValue(values[0], tone, false)}
        ${more ? `<button type="button" class="r3-more" data-maintenance-detail="${utils.escapeHtml(row.id)}" aria-label="查看${utils.escapeHtml(row.title)}的全部关联">+${more}</button>` : ""}
      </div>
      ${values.slice(1).map((item) => relationValue(item, tone, true)).join("")}
    `;
  }

  function revealAnnotationValue(anchor) {
    if (anchor?.dataset?.annotationCollapsed !== "true") return;
    const cell = anchor.closest("td");
    if (!cell) return;
    anchor.hidden = false;
    const more = cell.querySelector(".r3-more");
    if (!more) return;
    const remaining = Array.from(cell.querySelectorAll("[data-annotation-collapsed]")).filter((value) => value.hidden).length;
    more.hidden = remaining === 0;
    more.textContent = remaining ? `+${remaining}` : "";
  }

  function renderServiceRow(row, selectedId, parentId, hidden = false) {
    const hiddenAttr = hidden ? " hidden" : "";
    const label = displayValue(row.serviceLabel);
    const id = utils.escapeHtml(row.id);
    const title = utils.escapeHtml(row.title);
    const identity = row.id ? ` data-annotation-row-label="${utils.escapeHtml(label)}" data-maintenance-id="${id}"` : "";
    const scope = display.serviceScopeAttrs?.(utils, row) || "";
    const code = utils.escapeHtml(row.code);
    const labelCell = row.id
      ? `<button type="button" class="r3-service" data-maintenance-detail="${id}" data-service-code="${code}"${scope} aria-label="${utils.escapeHtml(label)}的详情">
           <strong${annotationAttrs(label)}>${title}</strong>
           <small>${code}</small>
         </button>`
      : `<span class="r3-service"${scope}><strong>${title}</strong><small>${code}</small></span>`;
    return `
      <tr class="maintenance-data-row standard-group-detail ${row.id && row.id === selectedId ? "active" : ""}" data-standard-parent="${utils.escapeHtml(parentId)}" data-standard-lineage="${utils.escapeHtml(parentId)}"${identity}${hiddenAttr}>
        <td data-annotation-column="1">${labelCell}</td>
        <td data-annotation-column="2">${ownershipList(row.ownershipFocuses, "—")}</td>
        <td data-annotation-column="3">${relationSummary(row, row.linkedModuleMeasures, "modules")}</td>
        <td data-annotation-column="4">${relationSummary(row, row.linkedSystems, "systems")}</td>
        <td data-annotation-column="5">${relationSummary(row, environmentItemsForRow(row), "env")}</td>
      </tr>`;
  }

  function renderGroupedRows(rows, scopeGroups, selectedId, search) {
    const groups = utils.list(scopeGroups).length ? utils.list(scopeGroups) : [{ id: "ungrouped", label: "全部服务", count: utils.list(rows).length, rows }];
    const { expandedGroups, hasSavedExpandedGroups } = expandedGroupState();
    const expandAll = shouldExpandGroups(search);
    return groups
      .map((group, index) => {
        const id = groupId(`technical-service-scope-${index}-${group.id || group.label}`);
        const serviceRows = utils.list(group.rows);
        // Named management and operations categories use their own keys, not a scope code.
        const scopeCode = group.code && group.code === group.id ? group.code : "";
        const expanded = (!hasSavedExpandedGroups && !selectedId && index === 0) || expandAll || expandedGroups.has(id) || Boolean(selectedId && serviceRows.some((row) => row.id === selectedId));
        return `
          <tr class="standard-group-row service-scope-table-group depth-0 ${expanded ? "expanded" : ""}" data-standard-group="${utils.escapeHtml(id)}"
              data-service-group-id="${utils.escapeHtml(group.id)}" data-service-scope-code="${utils.escapeHtml(scopeCode)}">
            <td colspan="5">
              <button class="standard-group-toggle" type="button" aria-expanded="${expanded ? "true" : "false"}">
                <span class="standard-group-caret">›</span>
                <span class="standard-group-main">
                  <strong>${utils.escapeHtml(group.label || "待补充作用域")}</strong>
                </span>
                <em>${scopeCode ? "本域分组" : "本组"} ${utils.escapeHtml(group.count ?? serviceRows.length)} 项服务</em>
              </button>
            </td>
          </tr>
          ${serviceRows.map((row) => renderServiceRow(row, selectedId, id, !expanded)).join("")}
        `;
      })
      .join("");
  }

  function saveExpandedState(table) {
    if (!table) return;
    const expandedGroups = [...table.querySelectorAll(".standard-group-row[data-standard-group]")]
      .filter((row) => row.querySelector(".standard-group-toggle")?.getAttribute("aria-expanded") === "true")
      .map((row) => row.dataset.standardGroup)
      .filter(Boolean);
    writeTableState({ expandedGroups });
  }

  function saveScrollState() {
    const table = document.querySelector(".technical-service-maintenance-table[data-technical-service-table='true']");
    if (!table) return;
    const scrollBox = table.closest(".maintenance-table-scroll");
    writeTableState({
      scrollY: window.scrollY || document.documentElement.scrollTop || 0,
      scrollTop: scrollBox?.scrollTop || 0,
      scrollLeft: scrollBox?.scrollLeft || 0,
    });
  }

  function scheduleScrollRestore() {
    if (!pendingScrollRestore) return;
    pendingScrollRestore = false;
    const state = readTableState();
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const table = document.querySelector(".technical-service-maintenance-table[data-technical-service-table='true']");
        const scrollBox = table?.closest(".maintenance-table-scroll");
        if (scrollBox && Number.isFinite(Number(state.scrollTop))) scrollBox.scrollTop = Number(state.scrollTop) || 0;
        if (scrollBox && Number.isFinite(Number(state.scrollLeft))) scrollBox.scrollLeft = Number(state.scrollLeft) || 0;
        if (Number.isFinite(Number(state.scrollY))) window.scrollTo(0, Number(state.scrollY) || 0);
      });
    });
  }

  function render({ rows, scopeGroups, selectedId, emptyState, search }) {
    const tableRows = utils.list(rows);
    if (!tableRows.length) {
      return `<div class="maintenance-empty-state">${utils.escapeHtml(emptyState || "暂无安全技术服务。")}</div>`;
    }
    const html = `
      <div class="maintenance-table-scroll">
        <table class="maintenance-data-table technical-service-maintenance-table" data-technical-service-table="true">
          <thead>
            <tr>
              <th>${utils.escapeHtml(display.label?.("security_technical_service", "安全技术服务") || "安全技术服务")}</th>
              <th>能力 / 关注点</th>
              <th>技术模块 / 措施</th>
              <th>安全系统</th>
              <th>信息化环境</th>
            </tr>
          </thead>
          <tbody>
            ${renderGroupedRows(tableRows, scopeGroups, selectedId, search)}
          </tbody>
        </table>
      </div>
    `;
    if (!selectedId) scheduleScrollRestore();
    return html;
  }

  document.addEventListener("click", (event) => {
    const toggle = event.target.closest?.(".technical-service-maintenance-table .standard-group-toggle");
    if (!toggle) return;
    const table = toggle.closest(".technical-service-maintenance-table");
    window.setTimeout(() => saveExpandedState(table), 0);
  });

  window.addEventListener(
    "scroll",
    () => {
      if (!document.querySelector(".technical-service-maintenance-table[data-technical-service-table='true']")) return;
      window.clearTimeout(scrollSaveTimer);
      scrollSaveTimer = window.setTimeout(saveScrollState, 120);
    },
    true,
  );

  components.TechnicalServiceMaintenanceTable = { render, revealAnnotationValue };
})();
