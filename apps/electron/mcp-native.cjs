const MCP_NATIVE_IPC_CHANNELS = Object.freeze({
  getRuntimeStatus: "sapd:mcp-native:get-runtime-status",
  runtimeStatusChanged: "sapd:mcp-native:runtime-status-changed",
});

const CONTROL_CONTRACT_VERSION = "sapd-mcp-control-v2";
const RUNTIME_STATES = new Set(["idle", "starting", "ready", "stopping", "stopped", "error"]);

const SAFE_ERROR_MESSAGES = Object.freeze({
  MCP_NATIVE_UNAVAILABLE: "本机 MCP 运行环境尚未就绪。",
});

class McpNativeError extends Error {
  constructor(code) {
    super(SAFE_ERROR_MESSAGES[code] || "本机 MCP 运行状态不可用。");
    this.name = "McpNativeError";
    this.code = code;
  }
}

function normalizedBaseUrl(value) {
  let parsed;
  try {
    parsed = new URL(String(value || ""));
  } catch {
    throw new McpNativeError("MCP_NATIVE_UNAVAILABLE");
  }
  if (
    parsed.protocol !== "http:"
    || parsed.hostname !== "127.0.0.1"
    || !parsed.port
    || parsed.username
    || parsed.password
    || (parsed.pathname !== "/" && parsed.pathname !== "")
    || parsed.search
    || parsed.hash
  ) {
    throw new McpNativeError("MCP_NATIVE_UNAVAILABLE");
  }
  return `http://127.0.0.1:${parsed.port}`;
}

function assertTrustedRenderer(senderUrl, isMainFrame, baseUrl) {
  if (!isMainFrame) throw new McpNativeError("MCP_NATIVE_UNAVAILABLE");
  let sender;
  try {
    sender = new URL(String(senderUrl || ""));
  } catch {
    throw new McpNativeError("MCP_NATIVE_UNAVAILABLE");
  }
  const expected = normalizedBaseUrl(baseUrl);
  if (sender.origin !== expected || sender.username || sender.password) {
    throw new McpNativeError("MCP_NATIVE_UNAVAILABLE");
  }
}

function sanitizeRuntimeStatus(value = {}) {
  const state = RUNTIME_STATES.has(value.state) ? value.state : "error";
  const code = /^[A-Z][A-Z0-9_]{2,63}$/.test(String(value.code || ""))
    ? String(value.code)
    : "";
  const messages = {
    idle: "本地 MCP 服务尚未启动。",
    starting: "正在启动本地 MCP 服务…",
    ready: "本地 MCP 服务已就绪。",
    stopping: "正在停止本地 MCP 服务…",
    stopped: "本地 MCP 服务已停止。",
    error: "本地 MCP 服务发生错误，请查看现有日志。",
  };
  return Object.freeze({
    contract_version: CONTROL_CONTRACT_VERSION,
    available: state === "ready",
    platform: process.platform,
    state,
    code,
    message: messages[state],
    endpoint: "http://127.0.0.1:28775/mcp",
    auth_mode: "none",
  });
}

function createMcpNativeController({ getBaseUrl, getRuntimeStatus }) {
  if (typeof getBaseUrl !== "function" || typeof getRuntimeStatus !== "function") {
    throw new TypeError("MCP native controller requires runtime accessors");
  }
  return Object.freeze({
    getRuntimeStatus: () => sanitizeRuntimeStatus(getRuntimeStatus()),
    assertTrustedRenderer: (senderUrl, isMainFrame) =>
      assertTrustedRenderer(senderUrl, isMainFrame, getBaseUrl()),
  });
}

module.exports = {
  MCP_NATIVE_IPC_CHANNELS,
  McpNativeError,
  createMcpNativeController,
  normalizedBaseUrl,
  sanitizeRuntimeStatus,
};
