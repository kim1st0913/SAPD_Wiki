#!/usr/bin/env node

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

const index = read("frontend/capability-browser/index.html");
const app = read("frontend/capability-browser/app.js");
const shell = read("frontend/capability-browser/components/AppShell.js");
const dataClient = read("frontend/capability-browser/dataClient.js");
const settingsSource = read("frontend/capability-browser/components/SystemSettings.js");
const settingsCss = read("frontend/capability-browser/system-settings.css");

assert.equal(index.match(/id="settingsWorkspace"/g)?.length, 1, "settings workspace id must be unique");
assert.match(index, /system-settings\.css\?v=mcp-loopback-http-20260920-4/);
assert.match(index, /dataClient\.js\?v=mcp-loopback-http-20260920-4/);
assert.match(index, /components\/SystemSettings\.js\?v=mcp-loopback-http-20260920-4/);
assert.match(index, /app\.js\?v=mcp-loopback-http-20260920-4/);
assert.ok(index.indexOf("components/SystemSettings.js") < index.indexOf("./app.js"), "settings component must load before app.js");

assert.match(shell, /data-app-route="\/settings\/system"/);
assert.match(shell, /data-app-route="\/settings\/ai-integration"/);
assert.match(shell, /\/settings\/privacy-audit/);
assert.match(shell, /MCP 状态监测/);
assert.match(shell, /MCP 服务/);
assert.match(shell, /本机只读服务/);
assert.doesNotMatch(shell, /安全连接证书|客户端授权|data-settings-anchor="aiCertificatePanel"/);

for (const name of ["mcpControlPanel", "mcpStart", "mcpStop", "mcpRetry", "mcpCheck", "mcpConnections", "mcpAudit"]) {
  assert.match(dataClient, new RegExp(`${name}:`), `${name} must remain in the data client`);
}
for (const route of [
  "/api/v1/mcp/control-panel",
  "/api/v1/mcp/actions/start",
  "/api/v1/mcp/actions/stop",
  "/api/v1/mcp/actions/retry",
  "/api/v1/mcp/diagnostics/actions/check",
  "/api/v1/mcp/connections",
  "/api/v1/mcp/audit",
]) {
  assert.match(dataClient, new RegExp(route.replaceAll("/", "\\/")));
}
assert.match(dataClient, /getMcpConnections/);
assert.match(dataClient, /getMcpAuditPage/);
assert.doesNotMatch(dataClient, /certificate|authorization|configured-port|configured_port/);
assert.match(app, /startMcpService/);
assert.match(app, /stopMcpService/);
assert.match(app, /retryMcpService/);
assert.match(app, /checkMcpService/);
assert.match(app, /mcpRequestId/);
assert.match(app, /expectedStateVersion/);
assert.match(app, /mcpAuditPage/);
assert.match(app, /data-mcp-audit-page/);
assert.doesNotMatch(app, /prepareMcpCertificateAction|confirmMcpCertificateAction|waitForMcpCertificateOperation/);
assert.doesNotMatch(app, /prepareMcpCertificateAction|confirmMcpCertificateAction|waitForMcpCertificateOperation|authorization/);

assert.match(settingsSource, /http:\/\/127\.0\.0\.1:28775\/mcp/);
assert.match(settingsSource, /复制地址/);
assert.match(settingsSource, /复制配置/);
assert.match(settingsSource, /streamableHttp/);
assert.match(settingsSource, /诊断与最近错误/);
assert.match(settingsSource, /重新检查/);
assert.match(settingsSource, /客户端连接记录/);
assert.match(settingsSource, /隐私边界/);
assert.match(settingsSource, /data-mcp-audit-page/);
assert.doesNotMatch(settingsSource, /客户端字段兼容性未在此环境实测|证书|OAuth|授权请求|密钥|Keychain|DPAPI|Node|npx|open_local_logs|retry_service|stop_the_other_local_service|mcpLogs|查看运行日志|data-mcp-authorization-action|data-mcp-request-confirmation/);
assert.match(settingsSource, /"mcpServers"/);
assert.match(settingsSource, /"sapd-wiki"/);

const context = vm.createContext({ window: { sapdComponents: {} } });
vm.runInContext(settingsSource, context, { filename: "SystemSettings.js" });
const component = context.window.sapdComponents.SystemSettings;
const systemHtml = component.render({
  route: "/settings/system",
  system: {
    currentVersion: "0.4.3",
    dataRoot: "/tmp/SAPDWiki",
    importDirectory: "/tmp/SAPDWiki/import",
    downloadDirectory: "/tmp/SAPDWiki/export",
  },
});
for (const label of ["当前版本", "App 保存位置", "文件上传路径", "文件下载路径"]) {
  assert.match(systemHtml, new RegExp(label));
}
assert.match(systemHtml, /0\.4\.3/);

const aiHtml = component.render({
  route: "/settings/ai-integration",
  mcp: {
    contract_version: "sapd-mcp-control-v2",
    status: { service_state: "ready", desired_state: "enabled", recoverable_error: null },
    settings: {
      configured_port: 28775,
      canonical_url: "http://127.0.0.1:28775/mcp",
      control_capabilities: { service_control: true, diagnostics_check: true },
    },
    diagnostics: {
      overall_state: "ready",
      last_checked_at: "2026-09-20T00:00:00Z",
      checks: [{ check_id: "loopback_http", status: "pass", recovery_action: null }],
    },
    recent_errors: [],
    connections: [{ display_name: "WorkBuddy", client_version: "1.2.3", protocol_version: "2025-11-25", first_connected_at: "2026-09-20T00:00:00Z", last_connected_at: "2026-09-20T00:01:00Z", last_tool_call_at: "2026-09-20T00:01:05Z", status: "observed" }],
    audit: { state: "ready", enabled: true, event_count: 2, last_event_at: "2026-09-20T00:01:05Z", retention_days: 30, max_events: 100, retention_bytes: 20971520, display_limit: 30, page: 1, page_size: 10, page_count: 1, recent_events: [{ occurred_at: "2026-09-20T00:01:05Z", first_occurred_at: "2026-09-20T00:01:05Z", last_occurred_at: "2026-09-20T00:01:05Z", occurrence_count: 1, event_type: "TOOL_CALL", tool_name: "search_knowledge", result_code: "OK", returned_count: 1, duration_ms: 5, correlation_id: "corr-12345678" }] },
  },
});
for (const label of [
  "本地 MCP 服务",
  "已启动",
  "http://127.0.0.1:28775/mcp",
  "连接配置",
  "客户端连接记录",
  "复制地址",
  "复制配置",
  "诊断与最近错误",
  "重新检查",
]) {
  assert.match(aiHtml, new RegExp(label));
}
assert.match(aiHtml, /data-mcp-settings-action="stop"/);
assert.match(aiHtml, /data-mcp-settings-action="check"/);
assert.match(aiHtml, /data-mcp-copy-url="http:\/\/127\.0\.0\.1:28775\/mcp"/);
assert.match(aiHtml, /data-mcp-copy-workbuddy/);
assert.match(aiHtml, /data-workbuddy-json/);
assert.doesNotMatch(aiHtml, /证书|OAuth|授权|密钥|Keychain|DPAPI|npx|Node|open_local_logs|retry_service|stop_the_other_local_service|查看运行日志|data-mcp-log-view/);

const privacyHtml = component.render({
  route: "/settings/privacy-audit",
  mcp: {
    connections: [{ display_name: "WorkBuddy", client_version: "1.2.3", protocol_version: "2025-11-25", first_connected_at: "2026-09-20T00:00:00Z", last_connected_at: "2026-09-20T00:01:00Z", last_tool_call_at: "2026-09-20T00:01:05Z", status: "observed" }],
    audit: { state: "ready", enabled: true, event_count: 1, last_event_at: "2026-09-20T00:01:05Z", retention_days: 30, max_events: 100, retention_bytes: 20971520, display_limit: 30, page: 1, page_size: 10, page_count: 1, recent_events: [{ occurred_at: "2026-09-20T00:01:05Z", first_occurred_at: "2026-09-20T00:01:05Z", last_occurred_at: "2026-09-20T00:01:05Z", occurrence_count: 1, event_type: "TOOL_CALL", tool_name: "search_knowledge", result_code: "OK", returned_count: 1, duration_ms: 5, correlation_id: "corr-12345678" }] },
  },
});
for (const label of ["隐私与审计", "客户端连接记录", "审计记录", "搜索知识库", "下一页"]) assert.match(privacyHtml, new RegExp(label));
assert.doesNotMatch(privacyHtml, /data-mcp-authorization-action|data-mcp-request-confirmation|撤销/);

const stoppedHtml = component.render({
  route: "/settings/ai-integration",
  mcp: {
    contract_version: "sapd-mcp-control-v2",
    status: {
      service_state: "error",
      desired_state: "enabled",
      recoverable_error: { code: "PORT_IN_USE", recovery_action: "stop_the_other_local_service" },
    },
    settings: {
      configured_port: 28775,
      canonical_url: "http://127.0.0.1:28775/mcp",
      control_capabilities: { service_control: true, diagnostics_check: true },
    },
    diagnostics: { overall_state: "degraded", last_checked_at: null, checks: [] },
    recent_errors: [{ occurred_at: "2026-09-20T00:00:00Z", code: "PORT_IN_USE", recovery_action: "stop_the_other_local_service" }],
  },
});
assert.match(stoppedHtml, /固定端口被占用/);
assert.match(stoppedHtml, /data-mcp-settings-action="retry"/);
assert.match(stoppedHtml, /固定端口被占用/);
assert.match(stoppedHtml, /停止正在使用 28775 的本地服务/);
assert.doesNotMatch(stoppedHtml, /PORT_IN_USE|stop_the_other_local_service|open_local_logs/);

const sentinelHtml = component.render({ route: "/settings/ai-integration", mcp: null });
for (const forbidden of ["token-secret-sentinel", "private-key-sentinel", "passphrase-reference-sentinel", "absolute-path-sentinel", "raw-log-sentinel"]) {
  assert.doesNotMatch(sentinelHtml, new RegExp(forbidden));
}

console.log("system settings frontend contract: PASS");
