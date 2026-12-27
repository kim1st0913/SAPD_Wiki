(function () {
  const components = (window.sapdComponents = window.sapdComponents || {});
  const utils = components.utils;

  // Component labels identify a relationship. The detail target is always its owning system.
  function control(row, name, className) {
    const label = utils.escapeHtml(name);
    if (!row.id || name === "待补充") return `<span class="r4-unfilled">${label}</span>`;
    const context = className === "r4-arch-title" ? name : [row.title, name].filter(Boolean).join(" · ");
    return `<button type="button" class="${className}" data-r4-system-id="${utils.escapeHtml(row.id)}"
      aria-label="${utils.escapeHtml(context)}，查看系统详情">${label}</button>`;
  }

  function componentLabels(row, className) {
    const items = utils.list(row.components);
    if (!items.length) return '<span class="r4-unfilled">待补充</span>';
    return items.map((item) => control(row, utils.titleOf(item, "待补充"), className)).join("");
  }

  function comparison(rows) {
    if (!rows.some((row) => utils.list(row.components).length)) return "";
    return `<section class="r4-architecture">
      <div class="r4-arch-head"><h3>架构组件对照</h3><span>${rows.length} 类应用系统</span></div>
      ${rows.map((row) => `<div class="r4-arch-track">
        ${control(row, row.title || "待补充", "r4-arch-title")}
        <div class="r4-arch-lane">${componentLabels(row, "r4-arch-component")}</div>
      </div>`).join("")}
    </section>`;
  }

  function render({ rows, emptyState }) {
    const dataRows = utils.list(rows);
    if (!dataRows.length) return `<div class="maintenance-empty-state">${utils.escapeHtml(emptyState || "暂无应用系统目录数据。")}</div>`;
    return `
      <div class="maintenance-table-scroll application-system-directory-scroll">
        <table class="maintenance-data-table application-system-directory-table">
          <thead>
            <tr>
              <th>应用系统</th>
              <th>定义</th>
              <th>应用组件</th>
            </tr>
          </thead>
          <tbody>
            ${dataRows
              .map(
                (row) => `
                  <tr data-maintenance-id="${utils.escapeHtml(row.id)}">
                    <td><strong>${utils.escapeHtml(row.title || "待补充")}</strong></td>
                    <td>${utils.escapeHtml(row.description || "待补充")}</td>
                    <td><span class="application-component-preview">${componentLabels(row, "r4-component")}</span></td>
                  </tr>
                `,
              )
              .join("")}
          </tbody>
        </table>
        ${comparison(dataRows)}
      </div>
    `;
  }

  components.ApplicationSystemDirectoryTable = { render };
})();
