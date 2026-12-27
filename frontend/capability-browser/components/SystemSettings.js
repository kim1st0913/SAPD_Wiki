(function () {
  const components = (window.sapdComponents = window.sapdComponents || {});
  const MCP_URL = "http://127.0.0.1:28775/mcp";
  const text = (value) => (value == null ? "" : String(value));
  const list = (value) => (Array.isArray(value) ? value : []);
  const escapeHtml = (value) =>
    text(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const formatWorkbuddyJson = (url) => `{
  "mcpServers": {
    "sapd-wiki": {
      "type": "streamableHttp",
      "url": "${text(url).trim() || MCP_URL}"
    }
  }
}`;

  function pathRow(label, value, action, pending) {
    const displayValue = text(value).trim() || "未配置";
    return `
      <div class="system-settings-path-row">
        <dt>${escapeHtml(label)}</dt>
        <dd class="system-settings-code">${escapeHtml(displayValue)}</dd>
        <button type="button" data-settings-path-action="${escapeHtml(action)}" ${pending ? "disabled" : ""}>${pending === action ? "选择中…" : "更改路径"}</button>
      </div>
    `;
  }

  function tabs(route) {
    return `
      <nav class="system-settings-tabs maintenance-section-tabs" aria-label="系统设置">
        <button class="maintenance-section-tab ${route === "/settings/system" ? "active" : ""}" type="button" data-app-route="/settings/system" aria-current="${route === "/settings/system" ? "page" : "false"}">系统设置</button>
        <button class="maintenance-section-tab ${route === "/settings/ai-integration" ? "active" : ""}" type="button" data-app-route="/settings/ai-integration" aria-current="${route === "/settings/ai-integration" ? "page" : "false"}">AI 功能集成</button>
        <button class="maintenance-section-tab ${route === "/settings/privacy-audit" ? "active" : ""}" type="button" data-app-route="/settings/privacy-audit" aria-current="${route === "/settings/privacy-audit" ? "page" : "false"}">隐私与审计</button>
      </nav>
    `;
  }

  function renderSystem(model) {
    const settings = model.system || {};
    const version = text(settings.currentVersion).trim();
    return `
      <div class="system-settings-system" data-settings-page="system">
        <section class="system-settings-panel system-settings-system-summary" aria-labelledby="systemSettingsTitle">
          <header class="system-settings-system-summary-heading">
            <div>
              <h2 id="systemSettingsTitle">SAPD Wiki</h2>
              <p>本地文件位置</p>
            </div>
            ${version ? `<dl class="system-settings-version"><dt>当前版本</dt><dd>${escapeHtml(version)}</dd></dl>` : ""}
          </header>
        </section>
        <section class="system-settings-panel system-settings-storage" aria-labelledby="systemStorageTitle">
          <header class="system-settings-panel-heading"><div><h2 id="systemStorageTitle">文件与存储</h2><p>路径变更会在重启 SAPD Wiki 后完整生效。</p></div></header>
          <dl class="system-settings-path-list">
            ${pathRow("App 保存位置", settings.dataRoot, "dataRoot", model.pendingAction)}
            ${pathRow("文件上传路径", settings.importDirectory, "importDirectory", model.pendingAction)}
            ${pathRow("文件下载路径", settings.downloadDirectory, "downloadDirectory", model.pendingAction)}
          </dl>
        </section>
      </div>
    `;
  }

  function statusLabel(value) {
    return {
      ready: "已启动",
      starting: "启动中",
      stopping: "停止中",
      stopped: "已停止",
      error: "需要处理",
    }[value] || "状态未知";
  }

  function errorPresentation(code) {
    return {
      PORT_IN_USE: {
        title: "固定端口被占用",
        action: "请停止正在使用 28775 的本地服务后，再点击“重试启动”。",
      },
      SIDECAR_START_FAILED: {
        title: "服务启动失败",
        action: "请点击“重试启动”；如果仍未成功，请确认本机服务状态。",
      },
      SIDECAR_EXITED: {
        title: "服务意外退出",
        action: "请点击“重试启动”重新开启本地服务。",
      },
      RUNTIME_STATE_INVALID: {
        title: "运行状态需要修复",
        action: "请点击“重试启动”重新建立服务状态。",
      },
      SIDECAR_STOPPED: {
        title: "服务尚未启动",
        action: "请点击“启动 MCP”开启本地服务。",
      },
      MCP_NOT_READY: {
        title: "服务尚未就绪",
        action: "请稍候，或点击“启动 MCP”。",
      },
    }[text(code)] || {
      title: "本地服务需要检查",
      action: "请刷新状态后重试。",
    };
  }

  function renderServiceMessage(serviceState, recoverableError) {
    if (recoverableError) {
      const problem = errorPresentation(recoverableError.code);
      return `<div class="system-settings-mcp-problem" role="alert"><strong>${escapeHtml(problem.title)}</strong><span>${escapeHtml(problem.action)}</span></div>`;
    }
    const message = serviceState === "starting"
      ? "正在启动本机 MCP 服务，请稍候。"
      : serviceState === "stopping"
        ? "正在停止本机 MCP 服务，请稍候。"
        : serviceState === "stopped"
          ? "服务当前未启动。"
          : "连接本机知识库，提供只读知识工具。";
    return `<p class="system-settings-mcp-supporting">${escapeHtml(message)}</p>`;
  }

  function formatDateTime(value) {
    const normalized = text(value).trim();
    if (!normalized) return "尚无";
    const parsed = new Date(normalized);
    return Number.isNaN(parsed.getTime())
      ? normalized
      : parsed.toLocaleString("zh-CN", { hour12: false });
  }

  function auditEventPresentation(event = {}) {
    const eventType = text(event.event_type).trim();
    const toolName = text(event.tool_name).trim();
    const toolLabels = {
      search_knowledge: "搜索知识库",
      get_knowledge_object: "读取知识对象",
      get_related_knowledge: "查看关联知识",
      get_source_evidence: "查看引用",
      get_knowledge_version: "读取知识库版本",
    };
    const labels = {
      CONNECTION_INITIALIZED: "客户端连接",
      TOOL_CALL: toolLabels[toolName] || "工具调用",
      SERVICE_STARTED: "服务启动",
      SERVICE_STOPPED: "服务停止",
    };
    const legacyEvent = [
      "CLIENT_REGISTERED",
      "AUTHORIZATION_APPROVED",
      "AUTHORIZATION_DENIED",
      "AUTHORIZATION_TIMEOUT",
      "TOKEN_ISSUED",
      "TOKEN_REFRESHED",
      "TOKEN_REVOKED",
      "CLIENT_REVOKED",
      "REFRESH_REUSE",
    ].includes(eventType);
    const resultCode = text(event.result_code).trim();
    const result = resultCode === "OK"
      ? ["成功", "success"]
      : resultCode === "INVALID_INPUT" || resultCode === "POLICY_BLOCKED"
        ? ["需检查", "error"]
        : ["已记录", "warning"];
    const details = [
      event.returned_count == null ? "" : `返回 ${Number(event.returned_count) || 0} 条`,
      event.duration_ms == null ? "" : `用时 ${Number(event.duration_ms) || 0} 毫秒`,
    ].filter(Boolean);
    return {
      label: legacyEvent ? "历史连接事件" : labels[eventType] || "本机运行事件",
      subject: legacyEvent ? "历史记录" : eventType === "TOOL_CALL" ? "本地/未知调用方" : "本机服务",
      detail: legacyEvent
        ? "历史记录保留用于审计浏览；当前连接只记录访问元数据。"
        : eventType === "CONNECTION_INITIALIZED"
          ? "已记录客户端自报名称、版本和连接时间。"
          : details.length ? details.join(" · ") : "已记录本次本机操作。",
      result: result[0],
      tone: result[1],
    };
  }

  function readState(model, key, hasSnapshot) {
    const read = model.mcpReadState?.[key] || {};
    const error = text(read.error || (key === "service" ? model.mcpControlError : "")).trim();
    let status = read.status || (model.loading ? "loading" : hasSnapshot ? "ready" : "idle");
    if (error && status !== "loading") status = "error";
    if (status === "ready" && !hasSnapshot) status = "unknown";
    const fresh = status === "ready";
    const loadedAt = read.loadedAt ? formatDateTime(read.loadedAt) : "";
    const stale = !fresh && hasSnapshot && Boolean(loadedAt);
    const label = { error: "读取失败", loading: "正在读取", idle: "尚未读取" }[status] || "状态未知";
    const timestamp = loadedAt ? `${fresh ? "最近读取" : "上次成功读取"} ${loadedAt}${stale ? "，以下为上次快照" : ""}` : "";
    const subject = { service: "服务状态", connections: "客户端连接记录", audit: "审计记录" }[key];
    const unavailable = status === "error" ? subject + "读取失败。" : "";
    return {
      fresh, stale, label, status, subject,
      notice: [
        unavailable ? unavailable + error : "",
        timestamp,
      ].filter(Boolean).join(" · "),
    };
  }

  function readNotice(read) {
    const retry = ["error", "unknown", "degraded"].includes(read.status);
    if (!read.notice && !retry) return "";
    return `<div class="system-settings-actions" role="status">
      <span>${escapeHtml(read.notice || "未取得有效状态。")}</span>
      ${retry ? `<button type="button" data-settings-refresh aria-label="重新读取${escapeHtml(read.subject)}">重新读取</button>` : ""}
    </div>`;
  }

  function renderConnections(model) {
    const read = readState(model, "connections", Array.isArray(model.mcp?.connections));
    const connections = read.fresh || read.stale ? list(model.mcp?.connections) : [];
    const statusLabel = (value) => text(value) === "historical" ? "历史记录" : "已记录";
    return `
      <section id="mcpConnectionsPanel" class="system-settings-panel" data-settings-section="connections" aria-labelledby="mcpConnectionsTitle">
        <header class="system-settings-panel-heading">
          <div>
            <span>CLIENT CONNECTIONS</span>
            <h2 id="mcpConnectionsTitle">客户端连接记录</h2>
            <p>每次初始化成功后记录客户端自报的名称、版本和时间。桥接程序可能先发起探测，同一次使用会留下多条记录。记录不能证明软件身份或当前在线状态。</p>
          </div>
          <b class="system-settings-state">${!read.fresh ? read.label : connections.length ? `已记录 ${connections.length} 条` : "尚无记录"}</b>
        </header>
        ${readNotice(read)}
        ${connections.length
          ? `<div class="system-settings-table-scroll">
              <table class="system-settings-table" aria-label="客户端连接记录">
                <thead><tr><th>客户端</th><th>版本</th><th>首次连接</th><th>最近连接</th><th>最近工具调用</th><th>状态</th></tr></thead>
                <tbody>${connections.map((connection) => `
                  <tr>
                    <td><strong>${escapeHtml(connection.display_name || "未命名客户端")}</strong></td>
                    <td>${escapeHtml(connection.client_version || "未提供")}<br><small>${escapeHtml(connection.protocol_version || "协议版本未提供")}</small></td>
                    <td>${escapeHtml(formatDateTime(connection.first_connected_at))}</td>
                    <td>${escapeHtml(formatDateTime(connection.last_connected_at))}</td>
                    <td>${escapeHtml(formatDateTime(connection.last_tool_call_at))}</td>
                    <td>${escapeHtml(statusLabel(connection.status))}</td>
                  </tr>
                `).join("")}</tbody>
              </table>
            </div>`
          : read.fresh ? '<div class="system-settings-client-empty"><div><strong>尚无客户端连接记录</strong><span>客户端成功初始化并提供身份信息后，记录将显示在这里。</span></div></div>' : ""}
      </section>
    `;
  }

  function auditState(model) {
    const audit = model.mcp?.audit || {};
    const complete = ["ready", "degraded", "disabled"].includes(audit.state) &&
      Array.isArray(audit.recent_events) && Number.isInteger(audit.event_count) && audit.event_count >= 0;
    const read = readState(model, "audit", complete);
    if (!complete && audit.state === "unknown" && !model.mcpReadState?.audit) {
      read.status = "unknown";
      read.label = "状态未知";
    }
    if (read.fresh && audit.state === "degraded") {
      read.status = "degraded";
      read.notice = ["审计服务报告异常，记录可能不完整。", read.notice].filter(Boolean).join(" · ");
    }
    const available = read.fresh || read.stale;
    const meaningfulLimit = (n) => Number.isInteger(n) && n > 0;
    const displayLimit = available && meaningfulLimit(audit.display_limit) ? audit.display_limit : null;
    const pageSize = available && meaningfulLimit(audit.page_size) ? audit.page_size : null;
    const automatic = available && typeof audit.auto_prune_audit === "boolean" ? audit.auto_prune_audit : null;
    const hasThresholds = automatic && [audit.retention_days, audit.max_events, audit.retention_bytes].every(meaningfulLimit);
    const retention = automatic === false ? "已关闭，历史记录不自动删除"
      : hasThresholds ? `${audit.retention_days} 天、${audit.max_events.toLocaleString("zh-CN")} 条或 ${Number((audit.retention_bytes / 1048576).toFixed(3))} MB`
      : automatic ? "已启用，清理阈值待核对" : "未知";
    const pageRange = displayLimit && pageSize ? `最近 ${displayLimit} 条，每页读取 ${pageSize} 条并合并相似事件` : "未知";
    return { audit, read, available, retention, pageRange, displayLimit, pageSize };
  }

  function renderAudit({ audit, read, available, retention, pageRange, displayLimit, pageSize }) {
    const eventCount = available ? audit.event_count : null;
    const recentEvents = available ? list(audit.recent_events).slice(0, pageSize || 10) : [];
    const page = audit.page;
    const pageCount = audit.page_count;
    const paged = available && displayLimit && pageSize && Number.isInteger(page) && Number.isInteger(pageCount) && page >= 1 && page <= pageCount;
    const displayedEventCount = paged ? Math.min(eventCount, displayLimit) : 0;
    const pageStart = displayedEventCount ? ((page - 1) * pageSize) + 1 : 0;
    const pageEnd = displayedEventCount ? Math.min(displayedEventCount, page * pageSize) : 0;
    const state = read.fresh ? { ready: "记录正常", degraded: "异常，需核对", disabled: "未启用" }[audit.state] : read.label;
    return `
      <section class="system-settings-panel" data-settings-section="audit" aria-labelledby="privacyAuditTitle">
        <header class="system-settings-panel-heading">
          <div>
            <span>PRIVACY &amp; AUDIT</span>
            <h2 id="privacyAuditTitle">审计记录</h2>
            <p>按时间查看客户端连接、只读工具调用和处理结果。</p>
          </div>
          <b class="system-settings-state">${escapeHtml(state)}</b>
        </header>
        ${readNotice(read)}
        <dl class="system-settings-audit-grid">
          <div><dt>已记录事件</dt><dd><strong>${available ? escapeHtml(eventCount) + " 条" : "未知"}</strong></dd></div>
          <div><dt>最近事件</dt><dd>${available ? escapeHtml(formatDateTime(audit.last_event_at)) : "未知"}</dd></div>
          <div><dt>自动清理</dt><dd>${escapeHtml(retention)}</dd></div>
          <div><dt>页面范围</dt><dd>${escapeHtml(pageRange)}</dd></div>
        </dl>
        <div class="system-settings-audit-events" aria-label="最近审计事件">
          <div class="system-settings-audit-events-heading"><strong>最近记录</strong>${pageSize ? `<span>每页读取 ${escapeHtml(pageSize)} 条原始记录 · 自动合并相似成功事件</span>` : ""}</div>
          ${recentEvents.length
            ? `<div class="system-settings-audit-columns" aria-hidden="true"><span>时间</span><span>事件</span><span>记录内容</span><span>结果</span></div>
              <ol>${recentEvents.map((event) => {
                const view = auditEventPresentation(event);
                const firstOccurredAt = text(event.first_occurred_at).trim();
                const lastOccurredAt = text(event.last_occurred_at).trim();
                const timeTitle = firstOccurredAt && lastOccurredAt && firstOccurredAt !== lastOccurredAt
                  ? `${formatDateTime(firstOccurredAt)} 至 ${formatDateTime(lastOccurredAt)}`
                  : "";
                return `<li>
                  <time datetime="${escapeHtml(event.occurred_at)}"${timeTitle ? ` title="${escapeHtml(timeTitle)}"` : ""}>${escapeHtml(formatDateTime(event.occurred_at))}</time>
                  <span class="system-settings-audit-event-copy"><strong>${escapeHtml(view.label)}</strong><small>${escapeHtml(view.subject)}</small></span>
                  <span class="system-settings-audit-event-detail">${escapeHtml(view.detail)}</span>
                  <b class="system-settings-audit-result is-${escapeHtml(view.tone)}">${escapeHtml(view.result)}</b>
                </li>`;
              }).join("")}</ol>`
            : read.fresh && audit.state === "ready" && eventCount === 0
              ? '<div class="system-settings-audit-empty">暂无审计记录。客户端完成连接或调用只读工具后，将在这里显示操作时间、工具和结果。</div>'
              : read.fresh && eventCount > 0 ? '<div class="system-settings-audit-empty">未取得本页记录，请刷新状态。</div>' : ""}
          ${paged && read.fresh ? `<nav class="system-settings-audit-pagination" aria-label="审计记录分页">
            <span>原始记录 ${escapeHtml(pageStart)}–${escapeHtml(pageEnd)}，本页合并为 ${escapeHtml(recentEvents.length)} 组${eventCount > displayedEventCount ? `（共存储 ${escapeHtml(eventCount)} 条）` : ""}</span>
            <div><button type="button" data-mcp-audit-page="${escapeHtml(page - 1)}" ${page <= 1 ? "disabled" : ""}>上一页</button><b>第 ${escapeHtml(page)} / ${escapeHtml(pageCount)} 页</b><button type="button" data-mcp-audit-page="${escapeHtml(page + 1)}" ${page >= pageCount ? "disabled" : ""}>下一页</button></div>
          </nav>` : ""}
        </div>
        <p class="system-settings-panel-note" style="padding: 0 16px 16px;">记录客户端自报信息、连接、工具名称、返回数量、耗时和处理结果。不保存用户问题、搜索词、查询正文和知识正文。审计记录单独存储，不进入用户业务数据库。</p>
      </section>
    `;
  }

  function renderPrivacyAudit(model) {
    const state = auditState(model);
    const { read, retention, pageRange } = state;
    const storageTitle = read.stale ? "存储策略（上次快照）" : "存储与保留策略";
    return `
      <div class="system-settings-ai system-settings-privacy-audit" data-settings-page="privacy-audit">
        <section class="system-settings-audit-policy-grid" data-settings-section="audit-policy" aria-label="隐私与审计策略">
          <article class="system-settings-panel system-settings-audit-policy"><span>PRIVACY BOUNDARY</span><h2>隐私边界</h2><dl>
            <div><dt>会记录</dt><dd>客户端自报名称与版本、连接时间、工具名称、返回数量、耗时和处理结果</dd></div>
            <div><dt>不会记录</dt><dd>用户问题、搜索词、查询正文和知识正文</dd></div>
            <div><dt>使用目的</dt><dd>仅用于本机访问审计、安全检查和故障定位</dd></div>
          </dl></article>
          <article class="system-settings-panel system-settings-audit-policy"><span>STORAGE GOVERNANCE</span><h2>${storageTitle}</h2><dl>
            <div><dt>存储位置</dt><dd>独立 MCP 控制库，不进入用户业务数据库</dd></div>
            <div><dt>自动清理</dt><dd>${escapeHtml(retention)}</dd></div>
            <div><dt>页面范围</dt><dd>${escapeHtml(pageRange)}</dd></div>
          </dl></article>
        </section>
        ${renderConnections(model)}
        ${renderAudit(state)}
      </div>
    `;
  }

  function diagnosticLabel(status) {
    return { pass: "正常", fail: "未通过", warning: "需注意", unknown: "待检查" }[text(status)] || "待检查";
  }

  function checkLabel(checkId) {
    return {
      runtime: "运行环境",
      sidecar_process: "MCP 服务",
      loopback_http: "本机连接",
      desktop_runtime: "桌面运行环境",
    }[text(checkId)] || "服务检查";
  }

  function renderDiagnosticsAndErrors(model) {
    const mcp = model.mcp || {};
    const diagnostics = mcp.diagnostics || {};
    const checks = Array.isArray(diagnostics.checks) ? diagnostics.checks : [];
    const errors = Array.isArray(mcp.recent_errors) ? mcp.recent_errors : [];
    const overallState = text(diagnostics.overall_state);
    return `
      <details class="system-settings-panel system-settings-mcp-details" data-settings-section="mcp-diagnostics" ${model.openDiagnostics ? "open" : ""}>
        <summary><span><strong>诊断与最近错误</strong><small>${escapeHtml(diagnostics.last_checked_at ? `最近检查：${formatDateTime(diagnostics.last_checked_at)}` : "尚未检查")}</small></span><b class="system-settings-state is-${overallState === "ready" ? "ready" : overallState === "degraded" ? "warning" : "idle"}">${escapeHtml(overallState === "ready" ? "正常" : overallState === "degraded" ? "需处理" : "待检查")}</b></summary>
        <div class="system-settings-mcp-details-body">
          <div class="system-settings-mcp-checks" role="list">
            ${checks.map((check) => `<div class="system-settings-mcp-check" role="listitem"><span><strong>${escapeHtml(checkLabel(check.check_id))}</strong><small>${escapeHtml(diagnosticLabel(check.status))}</small></span><b class="is-${escapeHtml(check.status === "pass" ? "ready" : check.status === "fail" ? "error" : "idle")}">${escapeHtml(diagnosticLabel(check.status))}</b></div>`).join("") || '<p class="system-settings-empty">暂无检查结果。</p>'}
          </div>
          <div class="system-settings-actions system-settings-mcp-detail-actions">
            <button type="button" data-mcp-settings-action="check" ${model.pendingAction ? "disabled" : ""}>重新检查</button>
          </div>
          <div class="system-settings-mcp-errors">
            <strong>最近错误</strong>
            ${errors.length ? `<ul>${errors.map((error) => { const problem = errorPresentation(error.code); return `<li><span><b>${escapeHtml(problem.title)}</b><small>${escapeHtml(problem.action)}</small></span><time>${escapeHtml(formatDateTime(error.occurred_at))}</time></li>`; }).join("")}</ul>` : '<p class="system-settings-empty">暂无需要处理的错误。</p>'}
          </div>
        </div>
      </details>
    `;
  }

  function renderAi(model) {
    const mcp = model.mcp || {};
    const status = mcp.status || {};
    const settings = mcp.settings || {};
    const capabilities = settings.control_capabilities || {};
    const snapshotState = text(status.service_state || mcp.service_state);
    const read = readState(model, "service", ["ready", "stopped", "starting", "stopping", "error"].includes(snapshotState));
    const serviceState = read.fresh ? snapshotState : "unknown";
    const serviceLabel = read.fresh ? statusLabel(serviceState) : read.status === "error" ? "状态未知" : read.label;
    const running = serviceState === "ready";
    const transitioning = serviceState === "starting" || serviceState === "stopping";
    const errorState = serviceState === "error";
    const pending = Boolean(model.pendingAction);
    const action = running ? "stop" : errorState ? "retry" : "start";
    const configuredUrl = text(settings.canonical_url || MCP_URL).trim() || MCP_URL;
    return `
      <div class="system-settings-ai" data-settings-page="ai-integration">
        <section class="system-settings-panel system-settings-ai-overview" data-settings-section="mcp-service" aria-labelledby="aiOverviewTitle">
          <header class="system-settings-panel-heading">
            <div><span>LOCAL MCP</span><h2 id="aiOverviewTitle">本地 MCP 服务</h2>${read.fresh ? renderServiceMessage(serviceState, status.recoverable_error) : ""}</div>
            <b class="system-settings-state is-${running ? "ready" : errorState || read.status === "error" ? "error" : "idle"}">${escapeHtml(serviceLabel)}</b>
          </header>
          ${readNotice(read)}
          <dl class="system-settings-mcp-status-row">
            <div><dt>${read.stale ? "上次服务状态" : "服务状态"}</dt><dd class="${running ? "is-ready" : errorState ? "is-error" : ""}">${escapeHtml(read.stale ? statusLabel(snapshotState) : serviceLabel)}</dd></div>
            <div><dt>连接地址</dt><dd class="system-settings-code">${escapeHtml(configuredUrl)}</dd></div>
          </dl>
          <div class="system-settings-actions system-settings-mcp-primary-actions">
            ${read.fresh ? `<button class="is-primary" type="button" data-mcp-settings-action="${action}" ${(pending || transitioning || capabilities.service_control === false) ? "disabled" : ""}>${escapeHtml(pending || transitioning ? "处理中…" : action === "stop" ? "停止 MCP" : action === "retry" ? "重试启动" : "启动 MCP")}</button>` : ""}
          </div>
        </section>
        <section class="system-settings-panel system-settings-runtime-panel" data-settings-section="mcp-connection" aria-labelledby="mcpRuntimeTitle">
          <header class="system-settings-panel-heading"><div><span>CONNECTION</span><h2 id="mcpRuntimeTitle">连接配置</h2><p>仅限本机连接，免认证。启动服务后，复制地址或 WorkBuddy 配置即可连接。</p></div></header>
          <div class="system-settings-mcp-connection-grid">
            <div class="system-settings-mcp-connection-item">
              <span>HTTP Stream 地址</span>
              <code>${escapeHtml(configuredUrl)}</code>
              <button type="button" data-mcp-copy-url="${escapeHtml(configuredUrl)}">复制地址</button>
            </div>
            <div class="system-settings-mcp-connection-item">
              <details class="system-settings-mcp-config">
                <summary><span>WorkBuddy JSON 配置</span><small>查看配置</small></summary>
                <div>
                  <pre class="system-settings-workbuddy-json" data-workbuddy-json tabindex="0"><code>${escapeHtml(formatWorkbuddyJson(configuredUrl))}</code></pre>
                  <button type="button" data-mcp-copy-workbuddy>复制配置</button>
                </div>
              </details>
            </div>
          </div>
        </section>
        ${renderConnections(model)}
        ${read.fresh ? renderDiagnosticsAndErrors(model) : ""}
      </div>
    `;
  }

  function render(model = {}) {
    const route = ["/settings/ai-integration", "/settings/privacy-audit"].includes(model.route)
      ? model.route
      : "/settings/system";
    const notice = typeof model.notice === "string" ? model.notice : model.notice?.message || "";
    const noticeTone = ["success", "error", "warning", "info"].includes(text(model.notice?.tone))
      ? text(model.notice.tone)
      : "info";
    return `
      <section class="system-settings-workspace" aria-busy="${model.loading ? "true" : "false"}">
        <div class="system-settings-toolbar">${tabs(route)}<button type="button" data-settings-refresh ${model.loading || model.pendingAction ? "disabled" : ""}>刷新状态</button></div>
        <div class="system-settings-notice is-${escapeHtml(noticeTone)}" role="status" aria-live="polite">${escapeHtml(notice)}</div>
        <div class="system-settings-scroll">${route === "/settings/system" ? renderSystem(model) : route === "/settings/privacy-audit" ? renderPrivacyAudit(model) : renderAi(model)}</div>
      </section>
    `;
  }

  components.SystemSettings = { render };
})();
