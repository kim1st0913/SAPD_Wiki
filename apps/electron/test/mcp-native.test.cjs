const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  McpNativeError,
  createMcpNativeController,
  normalizedBaseUrl,
  sanitizeRuntimeStatus,
} = require("../mcp-native.cjs");

const BASE_URL = "http://127.0.0.1:51888";

test("accepts only an exact HTTP 127.0.0.1 backend origin", () => {
  assert.equal(normalizedBaseUrl(`${BASE_URL}/`), BASE_URL);
  for (const value of [
    "https://127.0.0.1:51888",
    "http://localhost:51888",
    "http://127.0.0.1:51888/path",
    "http://user@127.0.0.1:51888",
  ]) {
    assert.throws(() => normalizedBaseUrl(value), McpNativeError);
  }
});

test("native controller exposes only safe runtime status and renderer trust", () => {
  const controller = createMcpNativeController({
    getBaseUrl: () => BASE_URL,
    getRuntimeStatus: () => ({ state: "ready", code: "" }),
  });

  controller.assertTrustedRenderer(`${BASE_URL}/settings/ai-integration`, true);
  assert.deepEqual(controller.getRuntimeStatus(), {
    contract_version: "sapd-mcp-control-v2",
    available: true,
    platform: process.platform,
    state: "ready",
    code: "",
    message: "本地 MCP 服务已就绪。",
    endpoint: "http://127.0.0.1:28775/mcp",
    auth_mode: "none",
  });
});

test("renderer cannot choose an origin or bypass the main frame", () => {
  const controller = createMcpNativeController({
    getBaseUrl: () => BASE_URL,
    getRuntimeStatus: () => ({ state: "ready" }),
  });
  assert.throws(
    () => controller.assertTrustedRenderer("http://127.0.0.1:51889/", true),
    McpNativeError,
  );
  assert.throws(
    () => controller.assertTrustedRenderer(`${BASE_URL}/`, false),
    McpNativeError,
  );
});

test("runtime status drops untrusted fields and uses the fixed HTTP endpoint", () => {
  assert.deepEqual(sanitizeRuntimeStatus({
    state: "error",
    code: "BACKEND_EXITED",
    error: "C:\\Users\\Kim\\secret\\private-key.pem",
    logPath: "C:\\Users\\Kim\\Runtime\\logs",
  }), {
    contract_version: "sapd-mcp-control-v2",
    available: false,
    platform: process.platform,
    state: "error",
    code: "BACKEND_EXITED",
    message: "本地 MCP 服务发生错误，请查看现有日志。",
    endpoint: "http://127.0.0.1:28775/mcp",
    auth_mode: "none",
  });
});

test("preload exposes only the allowlisted runtime status bridge", () => {
  const preload = fs.readFileSync(path.join(__dirname, "..", "preload.cjs"), "utf8");
  assert.match(preload, /mcp:\s*Object\.freeze\(\{/);
  assert.match(preload, /getRuntimeStatus:\s*\(\)\s*=>\s*ipcRenderer\.invoke\(MCP_NATIVE_IPC_CHANNELS\.getRuntimeStatus\)/);
  assert.match(preload, /onRuntimeStatus:\s*\(callback\)\s*=>/);
  assert.doesNotMatch(preload, /confirmMcpCertificate|prepareCertificateAction|ipcRenderer\.(?:send|sendSync)\(/);
  assert.doesNotMatch(preload, /invoke:\s*ipcRenderer\.invoke|send:\s*ipcRenderer\.send/);
});

test("main starts the backend without bootstrap secrets", () => {
  const main = fs.readFileSync(path.join(__dirname, "..", "main.cjs"), "utf8");
  const packageJson = JSON.parse(
    fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8"),
  );
  assert.match(main, /stdio:\s*\["ignore", output, output\]/);
  assert.doesNotMatch(main, /SAPD_WIKI_MCP_NATIVE_CONFIRMATION_CAPABILITY|bootstrap-stdin|backendProcess\.stdin/);
  assert.match(main, /dialog\.showMessageBoxSync\(mainWindow/);
  assert.match(main, /mcpNativeController\.assertTrustedRenderer/);
  assert.match(main, /Number\(state\.pid\) === processHandle\.pid/);
  assert.match(main, /health\?\.data\?\.status !== "ok"/);
  assert.match(main, /publishBackendRuntimeStatus\("ready"\)/);
  assert.equal(packageJson.build.nsis.perMachine, false);
  assert.equal(packageJson.build.nsis.allowElevation, false);
  assert.equal(packageJson.build.nsis.deleteAppDataOnUninstall, false);
});
