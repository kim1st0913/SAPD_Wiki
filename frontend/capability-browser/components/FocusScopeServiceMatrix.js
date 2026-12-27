(function () {
  const components = (window.sapdComponents = window.sapdComponents || {});
  const utils = components.utils;
  const display = window.sapdDisplay || {};

  function technicalChipClass(kind) {
    if (display.chipClass) return display.chipClass(kind);
    if (kind.includes("模块")) return "technical-chip module-chip";
    if (kind.includes("措施")) return "technical-chip measure-chip";
    if (kind.includes("说明")) return "note-chip";
    return "";
  }

  function annotationAttrs(value) {
    return display.annotationValueAttrs?.(utils, value) || "";
  }

  function serviceScopeAttrs(item, kind = "") {
    if (display.inferredKindKey?.(item, kind) !== "security_technical_service") return "";
    return display.serviceScopeAttrs?.(utils, item) || "";
  }

  function relationTypeForKind(kind = "") {
    const normalized = utils.text(kind).trim();
    if (normalized.includes("服务")) return "security_technical_service";
    if (normalized.includes("模块")) return "security_technology_module";
    if (normalized.includes("措施")) return "security_technical_measure";
    return "";
  }

  function capabilityRelationAnchorAttrs(item, kind = "", context = {}) {
    const focusId = utils.text(context.focusId).trim();
    const relationType = utils.text(context.relationType || relationTypeForKind(kind)).trim();
    const objectId = utils.text(item?.id || item?.code || item?.serviceCode || item?.title || item?.name).trim();
    if (!focusId || !relationType || !objectId) return "";
    const targetRef = `capability_relation:${relationType}:${focusId}:${objectId}`;
    return [
      `data-capability-relation-target-ref="${utils.escapeHtml(targetRef)}"`,
      `data-capability-relation-type="${utils.escapeHtml(relationType)}"`,
      `data-capability-relation-focus-id="${utils.escapeHtml(focusId)}"`,
      `data-capability-relation-object-id="${utils.escapeHtml(objectId)}"`,
    ].join(" ");
  }

  function chipList(items, empty = "暂无", limit = Infinity, fallbackKind = "", context = {}) {
    if (display.relationChipList && !context.focusId) return display.relationChipList(utils, items, { empty, limit, kind: fallbackKind, showKind: true });
    const rows = utils.list(items).filter(Boolean);
    if (!rows.length) return `<span class="empty-inline">${utils.escapeHtml(empty)}</span>`;
    const visible = Number.isFinite(limit) ? rows.slice(0, limit) : rows;
    const more = rows.length - visible.length;
    return `${visible
      .map((item) => {
        const declared = item.kind || item.objectKind || fallbackKind;
        const key = display.inferredKindKey?.(item, declared);
        const kind = key ? display.label(key, declared) : declared;
        const isService = key === "security_technical_service" || utils.text(kind).includes("服务");
        const label = isService && display.serviceText ? display.serviceText(item) : utils.codeTitleOf(item);
        const annotationText = [isService ? "" : declared, label].filter(Boolean).join(" | ");
        const link = isService && context.focusId && context.relationType === "security_technical_service"
          && item.navigationId && item.id === item.navigationId;
        const tag = link ? "button" : "span";
        const action = link ? ` type="button" data-shell-service-id="${utils.escapeHtml(item.navigationId)}" data-shell-scope-id="${utils.escapeHtml(context.scopeId || "")}" title="查看服务详情"` : "";
        const content = display.technicalChipContent?.(utils, item, { kind, value: label, prefix: isService ? "" : kind })
          || `<span class="relation-chip-text">${utils.escapeHtml(label)}</span>`;
        return `<${tag}${action} class="relation-chip ${technicalChipClass(kind)}"${annotationAttrs(annotationText)}${serviceScopeAttrs(item, kind)} ${capabilityRelationAnchorAttrs(item, kind, context)}>${content}</${tag}>`;
      })
      .join("")}${more > 0 ? `<span class="relation-chip muted">+${more}</span>` : ""}`;
  }

  function exceptionDetails(row) {
    if (row.exceptionType !== "ambiguous_service_mapping") return "";
    return `
      <div class="mapping-exception">
        <details>
          <summary>候选服务 ${utils.list(row.candidateServices).length}</summary>
          <div class="source-chip-row">${chipList(row.candidateServices, "暂无候选服务", 8, "安全技术服务")}</div>
          <p>${utils.escapeHtml(row.exceptionMessage || "关联关系尚未确认")}</p>
        </details>
      </div>
    `;
  }

  function renderEmptyTechnicalMapping(rows) {
    return `
      <section class="semantic-panel technical-mapping-section">
        <div class="matrix-section-head">
          <div>
            <h3>技术视角映射矩阵</h3>
            <p>按作用域查看服务及对应的技术模块和措施</p>
          </div>
          <span>0 服务</span>
        </div>
        <div class="relationship-matrix-scroll semantic-scroll">
          <table class="semantic-mapping-table">
            <thead>
              <tr>
                <th>${utils.escapeHtml(display.label?.("scope_type", "作用域") || "作用域")}</th>
                <th>${utils.escapeHtml(display.label?.("security_technical_service", "安全技术服务") || "安全技术服务")}</th>
                <th>${utils.escapeHtml(display.label?.("security_module_or_measure", "安全技术模块/措施") || "安全技术模块/措施")}</th>
              </tr>
            </thead>
            <tbody>
              <tr class="semantic-empty-row">
                <td colspan="3"><div class="reference-empty">暂无作用域对应安全技术服务</div></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function render({ rows, summary = "" }) {
    const sourceRows = utils.list(rows);
    const mappingRows = sourceRows.filter((row) => row?.status === "ambiguous_service_mapping" || utils.list(row?.services).length);
    if (!mappingRows.length) return renderEmptyTechnicalMapping(sourceRows);
    return `
      <section class="semantic-panel technical-mapping-section">
        <div class="matrix-section-head">
          <div>
            <h3>技术视角映射矩阵</h3>
            <p>按作用域查看服务及对应的技术模块和措施</p>
          </div>
          ${summary ? `<span>${utils.escapeHtml(summary)}</span>` : ""}
        </div>
        <div class="relationship-matrix-scroll semantic-scroll">
          <table class="semantic-mapping-table">
            <thead>
              <tr>
                <th>${utils.escapeHtml(display.label?.("scope_type", "作用域") || "作用域")}</th>
                <th>${utils.escapeHtml(display.label?.("security_technical_service", "安全技术服务") || "安全技术服务")}</th>
                <th>${utils.escapeHtml(display.label?.("security_module_or_measure", "安全技术模块/措施") || "安全技术模块/措施")}</th>
              </tr>
            </thead>
            <tbody>
              ${mappingRows
                .map(
                  (row) => `
                    <tr>
                      <td><strong>${utils.escapeHtml(row.scope.code || "")}</strong><span>${utils.escapeHtml(row.scope.title)}</span></td>
                      <td>${row.status === "ambiguous_service_mapping" ? `<span class="missing-pill">${utils.escapeHtml(display.state?.("mapping_exception") || "映射异常")}</span>${exceptionDetails(row)}` : chipList(row.services, display.state?.("no_applicable_service") || "无适用服务", Infinity, "安全技术服务", { focusId: row.focus?.id, scopeId: row.scope?.id || row.scope?.code, relationType: "security_technical_service" })}</td>
                      <td>${row.status === "ambiguous_service_mapping" ? `<span class="empty-inline">${utils.escapeHtml(display.state?.("pending_review") || "待确认")}</span>` : chipList(row.modules, row.status === "no_service" ? display.state?.("not_applicable") || "不适用" : "—", Infinity, "", { focusId: row.focus?.id })}</td>
                    </tr>
                  `,
                )
                .join("") || '<tr><td colspan="3"><div class="reference-empty">暂无作用域对应安全技术服务</div></td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  components.FocusScopeServiceMatrix = { render };
})();
