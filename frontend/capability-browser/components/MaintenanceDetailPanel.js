(function () {
  const components = (window.sapdComponents = window.sapdComponents || {});
  const utils = components.utils;
  const display = window.sapdDisplay || {};

  function annotationAttrs(value) {
    return display.annotationValueAttrs?.(utils, value) || "";
  }

  function chipList(items, empty = "暂无") {
    const rows = utils.list(items).filter(Boolean);
    if (!rows.length) return `<span class="empty-inline">${utils.escapeHtml(empty)}</span>`;
    return rows
      .map((item) => {
        const label = utils.titleOf(item);
        return `<span class="relation-chip"${annotationAttrs(label)}><span class="relation-chip-text">${utils.escapeHtml(label)}</span></span>`;
      })
      .join("");
  }

  function valueText(value, empty = "待补充") {
    if (value == null || value === "") return empty;
    if (typeof value === "number" && Number.isNaN(value)) return empty;
    if (typeof value === "object") return utils.titleOf(value, empty);
    const normalized = utils.text(value).trim();
    return normalized && normalized !== "[object Object]" ? normalized : empty;
  }

  function sourceLocation(item) {
    const file = utils.text(item.file_name || item.file || item.source_file).split(/[\\/]/).pop();
    const sheet = item.source_sheet ?? item.sheet;
    const row = item.source_row ?? item.row;
    const column = item.source_column ?? item.column;
    const cell = item.source_cell ?? item.cell;
    const location = utils.text(item.content_location).trim();
    return [
      file,
      sheet && `工作表“${sheet}”`,
      cell && `单元格 ${cell}`,
      row != null && row !== "" && `第 ${row} 行`,
      column != null && column !== "" && `列 ${column}`,
      location && !/^(?:file:|[a-z]:|[\\/])/i.test(location) && location,
    ].filter(Boolean).join(" · ");
  }

  function evidenceMismatch(evidence) {
    return evidence.canonicalRef && utils.list(evidence.items).some((item) => item?.canonical_ref && item.canonical_ref !== evidence.canonicalRef);
  }

  function renderEvidence(detailPanel, evidence = {}) {
    const esc = utils.escapeHtml;
    const items = utils.list(evidence.items).filter(Boolean);
    const wrongObject = evidenceMismatch(evidence);
    const ready = evidence.status === "ready" && !wrongObject;
    const current = utils.text(evidence.knowledgeVersion).trim();
    const saved = utils.text(evidence.savedVersion).trim();
    const version = !saved ? "" : !current ? `记录时为 ${saved}`
      : current === saved ? "与记录时相同" : `版本已变化，记录时为 ${saved}`;
    const hashes = ready ? items.map((item) => utils.text(item.source_hash).trim()) : [];
    const savedHash = utils.text(evidence.savedSourceHash).trim();
    const fingerprint = !savedHash ? "" : hashes.includes(savedHash) ? "已找到记录时的来源指纹"
      : !hashes.length || hashes.includes("") || evidence.hasMore ? "来源指纹暂时无法核对" : "来源指纹已变化";
    const local = [...new Set(utils.list(detailPanel.sourceEvidence).filter(Boolean).map(sourceLocation).filter(Boolean))];
    const locations = ready ? [...new Set(items.map(sourceLocation).filter(Boolean))] : [];
    const failed = wrongObject || evidence.status === "error";
    const message = wrongObject ? "返回的来源与当前对象不一致，请重新读取。"
      : failed ? evidence.error || "来源读取失败，请重试。"
      : evidence.status === "loading" ? "正在读取来源与版本…"
      : ready && !locations.length ? "当前对象没有可核对的来源位置。"
      : !evidence.status && !local.length ? "当前对象暂无可核对的来源。" : "";
    const listLocations = (rows) => `<ul>${rows.map((entry) => `<li>${esc(entry)}</li>`).join("")}</ul>`;
    return `
      <details class="source-evidence-panel" data-maintenance-evidence${evidence.open ? " open" : ""}>
        <summary>来源与版本</summary>
        ${message ? `<p role="status">${esc(message)}</p>` : ""}
        ${failed || evidence.versionError ? '<button type="button" data-maintenance-evidence-retry>重新读取</button>' : ""}
        ${evidence.versionError ? `<p>${esc(evidence.versionError)}</p>` : ""}
        <p>知识版本 ${esc(current || "未知")}${version ? ` · ${esc(version)}` : ""}</p>
        ${fingerprint ? `<p>${esc(fingerprint)}</p>` : ""}
        ${locations.length ? listLocations(locations) : ""}
        ${ready && evidence.hasMore ? "<p>仅显示本次返回的部分来源。</p>" : ""}
        ${!locations.length && local.length ? `<h3 class="section-title">当前页面的来源位置</h3>${listLocations(local)}` : ""}
      </details>
    `;
  }

  function render({ detailPanel, evidence }) {
    if (!detailPanel) {
      return `
        <div class="detail-empty"><strong>请选择专项对象</strong><span>左侧表格选择一行后展示详情。</span></div>
      `;
    }
    const definition = evidence?.status === "ready" && !evidenceMismatch(evidence) ? utils.text(evidence.definition).trim() : "";
    const description = definition || detailPanel.description || "暂无说明";
    return `
      <div class="source-entity-code">${utils.escapeHtml(detailPanel.code || detailPanel.type || "专项对象")}</div>
      <h2 class="source-entity-title">${utils.escapeHtml(detailPanel.title || "未命名")}</h2>
      <p class="source-entity-desc">${detailPanel.type === "安全技术服务" ? "<strong>服务定义</strong> " : ""}${utils.escapeHtml(description)}</p>
      <div class="source-entity-grid maintenance-detail-grid">
        ${utils
          .list(detailPanel.facts)
          .map((fact) => {
            const value = definition && fact.label === "定义状态" ? "已提供" : valueText(fact.value);
            return `<div><span>${utils.escapeHtml(fact.label)}</span><strong${annotationAttrs(value)}>${utils.escapeHtml(value)}</strong></div>`;
          })
          .join("")}
      </div>
      ${utils
        .list(detailPanel.sections)
        .map(
          (section) => `
            <h3 class="section-title">${utils.escapeHtml(section.title)}</h3>
            <div class="source-chip-row">${chipList(section.items)}</div>
          `,
        )
        .join("")}
      ${renderEvidence(detailPanel, evidence || {})}
    `;
  }

  components.MaintenanceDetailPanel = { render, renderEvidence };
})();
