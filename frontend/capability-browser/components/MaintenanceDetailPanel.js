(function () {
  const components = (window.sapdComponents = window.sapdComponents || {});
  const utils = components.utils;
  const display = window.sapdDisplay || {};

  function annotationAttrs(value) {
    return display.annotationValueAttrs?.(utils, value) || "";
  }

  function chipList({ items, title, tone }, empty = "暂无") {
    const rows = utils.list(items).filter(Boolean);
    if (!rows.length) return `<span class="empty-inline">${utils.escapeHtml(empty)}</span>`;
    return rows
      .map((item) => {
        const label = utils.titleOf(item);
        // Preserve the prior annotation key, even when the visible label gains a code or type.
        const kind = title === display.relationLabel?.("security_technical_service") ? "安全技术服务"
          : tone === "modules" ? item.objectKind || item.kind : "";
        const key = display.inferredKindKey?.(item, kind);
        if (["security_technical_service", "security_technology_module", "security_technical_measure"].includes(key)) {
          const service = key === "security_technical_service";
          const attrs = service ? display.serviceScopeAttrs(utils, item) : "";
          const content = display.technicalChipContent(utils, item, { kind, value: service ? display.serviceText(item) : label });
          return `<span class="relation-chip ${display.chipClass(display.label(key))}"${annotationAttrs(label)}${attrs}>${content}</span>`;
        }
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

  function present(value) {
    const text = valueText(value, "");
    return text !== "" && !/^(?:待补充定义|暂无说明|待补充|暂无定义|未提供|\/|—)$/.test(text);
  }

  function render({ detailPanel }) {
    if (!detailPanel) {
      return '<div class="detail-empty"><strong>请选择专项对象</strong><span>左侧表格选择一行后展示详情。</span></div>';
    }
    const { type } = detailPanel;
    const code = valueText(detailPanel.code, "");
    const showCode = present(code) && code !== type && !code.includes("::") && !/^[a-f\d]{8}-[a-f\d-]{27,}$/i.test(code);
    let heading = detailPanel.title || type || "未命名";
    let description = valueText(detailPanel.description, "");
    // Some standards supply a single clause as both the heading and body.
    if (description === heading) {
      const split = heading.indexOf("本项要求包括");
      if (type === "标准控制项" && split > 0 && split < 72) {
        description = heading.slice(split);
        heading = heading.slice(0, split);
      } else if (heading.length > 48 && type) {
        heading = type;
      } else {
        description = "";
      }
    }
    const escaped = utils.escapeHtml(description);
    const body = type === "标准控制项" ? escaped.replace(/([：；])(?=[a-z][)）])/g, "$1<br>") : escaped;
    const facts = type === "安全技术服务" ? [] : utils.list(detailPanel.facts).filter((fact) =>
      window.sapdViewModels.isMaintenanceBusinessField(fact.label) && present(fact.value)
      && (type !== "标准控制项" || ![code, heading, description].includes(fact.value)),
    );
    const sections = utils.list(detailPanel.sections).filter((section) => utils.list(section.items).some(Boolean));
    return `
      <div class="r3-detail-head">
        ${showCode ? `<div class="source-entity-code">${utils.escapeHtml(code)}</div>` : ""}
        <h2 class="source-entity-title">${utils.escapeHtml(heading)}</h2>
        ${present(description) ? `<p class="source-entity-desc">${body}</p>` : ""}
      </div>
      ${facts.length ? `<dl class="r3-facts">${facts.map((fact) => {
        const value = valueText(fact.value);
        return `<div><dt>${utils.escapeHtml(fact.label)}</dt><dd${annotationAttrs(value)}>${utils.escapeHtml(value)}</dd></div>`;
      }).join("")}</dl>` : ""}
      ${sections.map((section) => `
        <section class="r3-refs"${section.tone ? ` data-tone="${utils.escapeHtml(section.tone)}"` : ""}>
          <h3 class="section-title">${utils.escapeHtml(section.title)}</h3>
          <div class="source-chip-row">${chipList(section)}</div>
        </section>
      `).join("")}
    `;
  }

  components.MaintenanceDetailPanel = { render };
})();
