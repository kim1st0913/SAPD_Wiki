// Exercise the actual three-read controller and settings renderer with synthetic envelopes.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const ui = new URL("../../frontend/capability-browser/", import.meta.url);
const app = readFileSync(new URL("app.js", ui), "utf8");
const component = readFileSync(new URL("components/SystemSettings.js", ui), "utf8");
const loader = app.slice(app.indexOf("async function loadMcpControlPanel("), app.indexOf("function mcpRequestId("));
const ai = "/settings/ai-integration";
const privacy = "/settings/privacy-audit";

function settings() {
  const state = { mcpReadState: { service: {}, connections: {}, audit: {} } };
  const calls = [];
  const fixtures = {
    service: { contract_version: "sapd-mcp-control-v2", status: { service_state: "ready" } },
    connections: [{ display_name: "mcp-remote-fallback-test" }, { display_name: "synthetic client" }],
    audit: { state: "ready", recent_events: [], event_count: 0 },
  };
  function fetchPart(key) {
    calls.push(key);
    if (fixtures[key] instanceof Error) throw fixtures[key];
    return { data: fixtures[key] };
  }
  const window = { sapdDataClient: {
    getMcpControlPanel: () => fetchPart("service"),
    getMcpConnections: () => fetchPart("connections"),
    getMcpAuditPage: () => fetchPart("audit"),
  } };
  const context = { state, window, syncMcpTopbarStatus() {} };
  runInNewContext(component, context);
  runInNewContext(loader, context);
  async function read(route) {
    calls.length = 0;
    await context.loadMcpControlPanel({ force: true });
    assert.deepEqual(calls, ["service", "connections", "audit"]);
    return window.sapdComponents.SystemSettings.render({
      route, mcp: state.mcpControlSnapshot, mcpReadState: state.mcpReadState,
    });
  }
  return { fixtures, read };
}

test("a failed connections read can be retried without reporting an empty list or a stopped service", async () => {
  const { fixtures, read } = settings();
  const connected = fixtures.connections;
  fixtures.connections = Error("private network details");
  const failed = await read(ai);
  assert.match(failed, /客户端连接记录读取失败/);
  assert.match(failed, /aria-label="重新读取客户端连接记录"/);
  assert.match(failed, /data-mcp-settings-action="stop"/);
  assert.doesNotMatch(failed, /尚无客户端连接记录|private network details/);
  fixtures.connections = connected;
  const ready = await read(ai);
  assert.match(ready, /已记录 2 条/);
  assert.match(ready, /桥接程序可能先发起探测/);
  assert.doesNotMatch(ready, /重新读取客户端连接记录/);
  fixtures.service = Error("offline");
  const unavailable = await read(ai);
  assert.match(unavailable, /服务状态读取失败/);
  assert.match(unavailable, /已记录 2 条/);
  assert.doesNotMatch(unavailable, /data-mcp-settings-action/);
});

test("audit failure, degradation, missing fields and recovery have distinct visible states", async () => {
  const { fixtures, read } = settings();
  const working = fixtures.audit;
  assert.match(await read(privacy), /记录正常/);
  fixtures.audit = Error("private audit details");
  const stale = await read(privacy);
  assert.match(stale, /审计记录读取失败/);
  assert.match(stale, /以下为上次快照/);
  assert.doesNotMatch(stale, /记录正常|private audit details/);
  fixtures.audit = { ...working, state: "degraded" };
  const partial = await read(privacy);
  assert.match(partial, /记录可能不完整/);
  assert.match(partial, /aria-label="重新读取审计记录"/);
  fixtures.audit = { state: "ready", recent_events: [] };
  const missing = await read(privacy);
  assert.match(missing, /状态未知/);
  assert.doesNotMatch(missing, /记录正常/);
  fixtures.audit = working;
  const ready = await read(privacy);
  assert.match(ready, /记录正常/);
  assert.doesNotMatch(ready, /重新读取审计记录|上次快照/);
});
