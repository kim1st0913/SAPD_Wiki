#!/usr/bin/env node
// Lightweight Chrome headless smoke check. It prints a short JSON summary only.

import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PAGE_TO_VIEW = {
  overview: "overview",
  capability: "capabilities",
  capabilities: "capabilities",
  "capability-mapping": "capabilities",
  environment: "environment",
  "environment-mapping": "environment",
  lifecycle: "dev-lifecycle",
  "dev-lifecycle": "dev-lifecycle",
  settings: "settings",
  standards: "maintenance",
  maintenance: "maintenance",
};

const GUIDE_ROUTE_EXPECTATIONS = {
  "/guides/security-architecture-design": { thumbs: 75 },
  "/guides/data-security-design": { thumbs: 43 },
  "/guides/light-planning": { thumbs: 46 },
};

const PLACEHOLDER_ROUTES = new Set([
  "/guides/security-governance-model",
  "/guides/maturity-model-usage",
  "/guides/others",
  "/knowledge/hype-cycle",
  "/knowledge/others",
  "/standards/others",
]);

const DEFAULT_REQUEST_TIMEOUT_MS = 3000;
const MAX_REQUEST_TIMEOUT_MS = 30000;
const requestedTimeoutMs = Number(process.env.SAPD_WIKI_SMOKE_REQUEST_TIMEOUT_MS || DEFAULT_REQUEST_TIMEOUT_MS);
const REQUEST_TIMEOUT_MS = Number.isFinite(requestedTimeoutMs) && requestedTimeoutMs > 0
  ? Math.min(Math.max(requestedTimeoutMs, 100), MAX_REQUEST_TIMEOUT_MS)
  : DEFAULT_REQUEST_TIMEOUT_MS;

function argValue(name, fallback = "") {
  const index = process.argv.indexOf(name);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hasFlag(name) {
  return process.argv.includes(name);
}

function fetchWithTimeout(url, options = {}) {
  return fetch(url, {
    ...options,
    signal: options.signal || AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

async function fetchJson(url) {
  const response = await fetchWithTimeout(url);
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.json();
}

async function fetchStatus(url) {
  const started = Date.now();
  try {
    const response = await fetchWithTimeout(url, { cache: "no-store" });
    await response.arrayBuffer();
    return {
      ok: response.ok,
      status: response.status,
      timeMs: Date.now() - started,
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      timeMs: Date.now() - started,
      error: error.message,
    };
  }
}

async function postJsonStatus(url, token, body, validate = () => true) {
  const started = Date.now();
  try {
    const response = await fetchWithTimeout(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { "X-SAPD-Session-Token": token } : {}),
      },
      body: JSON.stringify(body),
    });
    const payload = await response.json();
    const data = payload?.data || payload;
    return {
      ok: response.ok && validate(data),
      status: response.status,
      timeMs: Date.now() - started,
      dataState: data?.dataState || data?.data_state,
      error: data?.error || data?.message,
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      timeMs: Date.now() - started,
      error: error.message,
    };
  }
}

async function fetchTextStatus(url) {
  const started = Date.now();
  try {
    const response = await fetchWithTimeout(url, { cache: "no-store" });
    const text = await response.text();
    return {
      ok: response.ok,
      status: response.status,
      timeMs: Date.now() - started,
      text,
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      timeMs: Date.now() - started,
      text: "",
      error: error.message,
    };
  }
}

async function fetchJsonStatus(url, validate = () => true) {
  const started = Date.now();
  try {
    const response = await fetchWithTimeout(url, { cache: "no-store" });
    const payload = await response.json();
    const data = payload?.data || payload;
    return {
      ok: response.ok && validate(data),
      status: response.status,
      timeMs: Date.now() - started,
      dataState: data?.data_state || data?.dataState,
      error: data?.error || data?.message,
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      timeMs: Date.now() - started,
      error: error.message,
    };
  }
}

function isDeepBusinessRoute(route) {
  return /^\/(guides|knowledge|standards)\//.test(route || "");
}

// The isolated workspace accepts server-bound projects only. Never submit a
// browser-local score payload as a substitute for a project ID and revision.
async function isolatedMaturitySmoke(checks, root, auth, workspace, userDb) {
  const seed = "demo-project-002";
  const fixed = workspace.projectDetails?.[seed]?.project;
  const address = new URL(root);
  const safe = userDb?.persistent === false && userDb?.path === "memory://isolated-web-dev"
    && address.hostname === "127.0.0.1" && address.port !== "5173" && Boolean(auth);
  const trial = hasFlag("--maturity-trial");
  const endpoint = name => new URL("/api/v1/maturity/" + name, root).toString();
  checks.maturityUserStateBoundary = { ok: !trial || safe, persistent: userDb?.persistent };
  checks.maturityFixedSeed = { ok: fixed?.id === seed && fixed.fixedExample && fixed.readOnly };
  checks.maturitySummary = await fetchJsonStatus(endpoint("summary"), data =>
    data?.dataState === "ready" && Number.isInteger(data.total) && data.total === workspace.summary?.total);
  if (!safe || !trial || !checks.maturityFixedSeed.ok) {
    checks.maturityReport = { ok: !trial, skipped: true,
      reason: "Run --maturity-trial only on a disposable isolated workspace with an ephemeral user database." };
    return;
  }
  let current;
  const bound = () => ({ id: current.id, binding: current.binding, revision: current.revision });
  async function command(action, payload) {
    const response = await postJsonStatus(endpoint("project"), auth,
      { ...payload, action, requestId: randomUUID() }, data => {
        const next = data?.detail?.project;
        if (!data?.ok || !next?.temporaryTrial || next.trialSource !== seed || !next.binding ||
            !next.id || next.id === seed || (current && current.id !== next.id)) return false;
        current = next;
        return true;
      });
    checks["maturityTrial_" + action] = response;
    return response.ok;
  }
  if (!await command("trial", { seed })) return;
  try {
    checks.maturityCalculate = await postJsonStatus(endpoint("calculate"), auth, bound(), data =>
      data?.ok && data.summary?.statisticsReady === true && data.summary.completionRate === 100 &&
      data.summary.targetAchievementRate != null && data.calculationRun?.algorithmVersion === "sapd-maturity-v2.2.0");
    checks.maturityScoreExport = await postJsonStatus(endpoint("score/export"), auth, bound(), data =>
      data?.ok && data.package?.schemaVersion === "maturity-score-exchange-v2.2" &&
      Boolean(data.package.fileInfo?.structureHash && data.package.workbookBase64));
    const fresh = (await fetchJson(endpoint("workspace"))).data?.projectDetails?.[current.id];
    const entries = fresh?.scoreEntries || [];
    const point = entries.find(entry => entry.isApplicable !== false);
    checks.maturityTrialEntries = { ok: Boolean(point) && entries.length === workspace.template.stats.scoreItems };
    if (!checks.maturityTrialEntries.ok) return;
    point.elements = { organization: "L5", process: "L5", tool: "L5", data: "L5" };
    point.targetElements = { organization: "L1", process: "L1", tool: "L1", data: "L1" };
    point.targetLevel = "L1";
    if (!await command("save", { ...bound(), scoreEntries: entries })) return;
    checks.maturityIncompleteGate = await postJsonStatus(endpoint("calculate"), auth, bound(), data =>
      data?.ok && data.summary?.statisticsReady === false && data.summary.targetBelowCurrentCount > 0 &&
      data.summary.resultAvailability === "incomplete");
    checks.maturityReport = await postJsonStatus(endpoint("report"), auth, { ...bound(), formal: true }, data =>
      data?.ok === false && data.dataState === "rejected" && data.message?.includes("试用") && !data.persistence);
  } finally {
    await command("delete", { ...bound(), confirmed: true });
    checks.maturityTrialRemoved = await fetchJsonStatus(endpoint("workspace"), data =>
      !data?.projectDetails?.[current.id] && data?.projectDetails?.[seed]?.project?.readOnly === true &&
      data.summary?.total === workspace.summary.total);
  }
}

async function lightweightHttpSmoke({ pageName, baseUrl, route, reason }) {
  const rootUrl = new URL("/", baseUrl).toString();
  const pageUrl = new URL(route || "/", rootUrl);
  const healthUrl = new URL("/api/v1/health", rootUrl).toString();
  const initialUrl = new URL("/api/v1/capabilities/workspace-initial", rootUrl).toString();
  const page = await fetchTextStatus(pageUrl.toString());
  const checks = {
    page: {
      ok: page.ok,
      status: page.status,
      timeMs: page.timeMs,
      error: page.error,
    },
    health: await fetchStatus(healthUrl),
  };
  if (pageName === "capability" || pageName === "capabilities" || route === "/capability-mapping") {
    checks.capabilityInitial = await fetchJsonStatus(
      initialUrl,
      (data) =>
        data?.data_state === "ready" &&
        Array.isArray(data?.navigator?.tree) &&
        data.navigator.tree.length > 0 &&
        data?.compatibility?.mode === "initial_projection",
    );
  }
  if (pageName === "search" || route.startsWith("/search")) {
    checks.searchIndex = await fetchJsonStatus(
      new URL("/api/v1/search-index?q=M-PM.PR-00&limit=1", rootUrl).toString(),
      (data) => data?.data_state === "ready" && data?.package_type === "runtime-search-index" && Array.isArray(data?.results) && data.results.length > 0,
    );
  }
  if (pageName === "environment" || route === "/environment-mapping") {
    checks.environmentWorkbench = await fetchJsonStatus(
      new URL("/api/v1/data-packages/environment-workbench", rootUrl).toString(),
      (data) => Number(data?.meta?.stats?.information_environment) > 0 && Array.isArray(data?.navigator?.tree),
    );
  }
  if (pageName === "lifecycle" || pageName === "dev-lifecycle" || route === "/dev-lifecycle") {
    checks.lifecycleWorkbench = await fetchJsonStatus(
      new URL("/api/v1/data-packages/lifecycle-workbench", rootUrl).toString(),
      (data) => Number(data?.meta?.stats?.lifecycle_stage) > 0 && Array.isArray(data?.navigator?.tree),
    );
  }
  if (pageName === "standards" || route.startsWith("/standards/")) {
    checks.standardsIndex = await fetchJsonStatus(
      new URL("/api/v1/data-packages/standards-index", rootUrl).toString(),
      (data) =>
        data?.data_state === "ready" &&
        data?.package_type === "standards-index" &&
        Array.isArray(data?.frameworks) &&
        data.frameworks.length > 0 &&
        (!route.startsWith("/standards/") || data.frameworks.some((framework) => framework?.route === route)),
    );
  }
  if (pageName === "maturity" || route.startsWith("/workbench/maturity")) {
    const maturityUrl = new URL("/api/v1/maturity/workspace", rootUrl).toString();
    const healthPayload = await fetchJson(healthUrl);
    const healthData = healthPayload?.data || healthPayload;
    const sessionToken = healthData?.auth?.session_token || "";
    const userStatePersistent = healthData?.runtime?.user_database?.persistent;
    const workspaceResponse = await fetchWithTimeout(maturityUrl, { cache: "no-store" });
    const workspacePayload = await workspaceResponse.json();
    const workspaceData = workspacePayload?.data || workspacePayload;
    const template = workspaceData?.template || {};
    const detail = workspaceData?.projectDetails?.["demo-project-002"] || {};
    const completedEntries = (detail?.scoreEntries || []).map((entry) => entry?.isApplicable === false ? entry : {
      ...entry,
      targetLevel: "L5",
      targetElements: { organization: "L5", process: "L5", tool: "L5", data: "L5" },
    });
    let targetConflictInjected = false;
    const conflictingEntries = (detail?.scoreEntries || []).map((entry) => {
      if (entry?.isApplicable === false || targetConflictInjected) return entry;
      targetConflictInjected = true;
      return {
        ...entry,
        targetLevel: "L1",
        targetElements: { organization: "L1", process: "L1", tool: "L1", data: "L1" },
      };
    });
    checks.maturityWorkspace = {
      ok:
        workspaceResponse.ok &&
        workspaceData?.dataState === "ready" &&
        template?.version === "V2.1" &&
        template?.readOnly === true &&
        template?.stats?.capabilities === 32 &&
        template?.stats?.focuses === 91 &&
        template?.stats?.services === 160 &&
        template?.stats?.serviceMappings === 160 &&
        template?.stats?.platformEvidenceReferences === 6 &&
        template?.stats?.serviceItems === 154 &&
        template?.stats?.focusItems === 31 &&
        template?.stats?.scoreItems === 185 &&
        Object.values(workspaceData?.projectDetails || {}).every((projectDetail) => !Object.hasOwn(projectDetail?.project || {}, "scopeCodes")),
      status: workspaceResponse.status,
      timeMs: 0,
      stats: template?.stats,
    };
    checks.maturityComponent = await fetchStatus(new URL("/components/MaturityAssessmentWorkbench.js", rootUrl).toString());
    checks.maturityStylesheet = await fetchStatus(new URL("/maturity-assessment-workbench.css", rootUrl).toString());
    checks.maturityTemplateValidate = await postJsonStatus(
      new URL("/api/v1/maturity/template/validate", rootUrl).toString(),
      sessionToken,
      { template },
      (data) => data?.valid === true && Boolean(data?.snapshotId),
    );
    if (hasFlag("--maturity-trial") && workspaceData?.persistence !== "isolated_sqlite") {
      checks.maturityUserStateBoundary = { ok: false, error: "The trial check requires an isolated maturity workspace." };
    } else if (workspaceData?.persistence === "isolated_sqlite") {
      await isolatedMaturitySmoke(checks, rootUrl, sessionToken, workspaceData, healthData?.runtime?.user_database);
    } else {
      checks.maturityCalculate = await postJsonStatus(
        new URL("/api/v1/maturity/calculate", rootUrl).toString(),
        sessionToken,
        { project: detail?.project, template: detail?.template || template, scoreEntries: completedEntries },
        (data) => data?.ok === true && data?.summary?.statisticsReady === true && data?.summary?.completionRate === 100 && data?.summary?.targetAchievementRate != null && data?.calculationRun?.algorithmVersion === "sapd-maturity-v2.2.0",
      );
      checks.maturityIncompleteGate = await postJsonStatus(
        new URL("/api/v1/maturity/calculate", rootUrl).toString(),
        sessionToken,
        { project: { ...(detail?.project || {}), status: "scoring", readOnly: false }, template: detail?.template || template, scoreEntries: conflictingEntries },
        (data) => data?.ok === true && data?.summary?.statisticsReady === false && data?.summary?.targetBelowCurrentCount > 0 && data?.summary?.resultAvailability === "incomplete",
      );
      checks.maturityUserStateBoundary = {
        ok: typeof userStatePersistent === "boolean",
        persistent: userStatePersistent,
      };
      if (userStatePersistent === false) {
        checks.maturityReport = await postJsonStatus(
          new URL("/api/v1/maturity/report", rootUrl).toString(),
          sessionToken,
          { project: { ...(detail?.project || {}), status: "scoring", readOnly: false }, template: detail?.template || template, scoreEntries: completedEntries },
          (data) =>
            data?.ok === false &&
            data?.dataState === "assessment_incomplete" &&
            data?.error === "assessment_must_be_completed_before_report_generation" &&
            !Object.hasOwn(data || {}, "persistence"),
        );
      } else {
        checks.maturityReport = {
          ok: userStatePersistent === true,
          skipped: true,
          reason: "Report gate write probe is allowed only when runtime.user_database.persistent is false.",
        };
      }
      checks.maturityScoreExport = await postJsonStatus(
        new URL("/api/v1/maturity/score/export", rootUrl).toString(),
        sessionToken,
        { project: detail?.project, template: detail?.template || template, scoreEntries: detail?.scoreEntries || [] },
        (data) => data?.ok === true && data?.package?.schemaVersion === "maturity-score-exchange-v2.2" && Boolean(data?.package?.fileInfo?.structureHash),
      );
    }
  }
  if (isDeepBusinessRoute(route)) {
    checks.appBaseHref = {
      ok: page.text.includes('<base href="/"'),
      status: page.status,
      timeMs: page.timeMs,
    };
    checks.rootStylesheet = await fetchStatus(new URL("/styles.css", rootUrl).toString());
    checks.rootAppScript = await fetchStatus(new URL("/app.js", rootUrl).toString());
    const deepRelativeStylesheet = await fetchStatus(new URL(`${route.replace(/\/+$/, "")}/styles.css`, rootUrl).toString());
    checks.deepRelativeStylesheetBlocked = {
      ok: !deepRelativeStylesheet.ok,
      status: deepRelativeStylesheet.status,
      timeMs: deepRelativeStylesheet.timeMs,
    };
  }
  const result = Object.values(checks).every((item) => item.ok) ? "pass" : "fail";
  console.log(
    JSON.stringify(
      {
        page: pageName,
        url: pageUrl.toString(),
        baseUrl,
        route,
        browserSkipped: true,
        reason,
        checks,
        result,
      },
      null,
      2,
    ),
  );
  process.exitCode = result === "pass" ? 0 : 1;
}

async function waitForTarget(port, timeoutMs = 5000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const targets = await fetchJson(`http://127.0.0.1:${port}/json`);
      const page = targets.find((target) => target.type === "page") || targets[0];
      if (page?.webSocketDebuggerUrl) return page;
    } catch {
      await sleep(200);
    }
  }
  throw new Error("Chrome DevTools target not available");
}

function expectedViewFor(pageName, route) {
  if (PLACEHOLDER_ROUTES.has(route)) return "placeholder";
  if (route.startsWith("/settings")) return "settings";
  if (route.startsWith("/standards/")) return "maintenance";
  if (route.startsWith("/guides/")) return "content";
  if (pageName === "standards" || pageName === "maintenance") return "maintenance";
  if (pageName === "capability" || pageName === "capabilities") return "capabilities";
  if (pageName === "environment") return "environment";
  if (pageName === "lifecycle" || pageName === "dev-lifecycle") return "dev-lifecycle";
  if (pageName === "content") return "content";
  return PAGE_TO_VIEW[pageName] || pageName;
}

function sendFactory(ws) {
  let nextId = 1;
  const pending = new Map();
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (pending.has(message.id)) {
      const waiter = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) waiter.reject(new Error(`${message.error.message}: ${message.error.data || ""}`));
      else waiter.resolve(message.result);
    }
  });
  return (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
}

function waitForProcessExit(child, timeoutMs = 2500) {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve(true);
  return new Promise((resolve) => {
    const onExit = () => {
      clearTimeout(timer);
      resolve(true);
    };
    const timer = setTimeout(() => {
      child.off("exit", onExit);
      resolve(false);
    }, timeoutMs);
    child.once("exit", onExit);
  });
}

async function acquireChromeLaunchLock(timeoutMs = 120000) {
  const lockDir = join(tmpdir(), "sapd-system-chrome-smoke.lock");
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      mkdirSync(lockDir);
      writeFileSync(
        join(lockDir, "owner.json"),
        JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }, null, 2),
      );
      return () => {
        rmSync(lockDir, { recursive: true, force: true });
      };
    } catch {
      await sleep(500);
    }
  }
  throw new Error("System Chrome smoke lock timeout. Do not run --allow-system-chrome checks in parallel.");
}

async function main() {
  const pageName = argValue("--page", "overview");
  const view = PAGE_TO_VIEW[pageName] || pageName;
  const route = argValue("--route", "");
  const baseUrl = argValue("--url", "http://127.0.0.1:5173/");
  const width = Number(argValue("--width", "1440"));
  const height = Number(argValue("--height", "1000"));
  const port = Number(argValue("--debug-port", "9333"));
  const chromePath = argValue("--chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
  const allowSystemChrome = hasFlag("--allow-system-chrome") || process.env.SAPD_ALLOW_SYSTEM_CHROME_SMOKE === "1";
  const workspaceStateJson = argValue("--workspace-state-json", "");
  const maintenanceSearch = argValue("--maintenance-search", "");
  const screenshotName = argValue("--screenshot-name", pageName);
  const expectUserActions = hasFlag("--expect-user-actions");
  const guideExpectation = GUIDE_ROUTE_EXPECTATIONS[route] || null;
  const expectedGuidePage21 = guideExpectation ? `第 21 / ${guideExpectation.thumbs} 页` : "";
  const expectedGuidePage22 = guideExpectation ? `第 22 / ${guideExpectation.thumbs} 页` : "";
  const expectedGuidePage23 = guideExpectation ? `第 23 / ${guideExpectation.thumbs} 页` : "";
  const usesSystemGoogleChrome = chromePath.includes("/Applications/Google Chrome.app/");
  if (usesSystemGoogleChrome && !allowSystemChrome) {
    await lightweightHttpSmoke({
      pageName,
      baseUrl,
      route,
      reason:
        "Skipped launching system Google Chrome to avoid macOS crash reports. Use --allow-system-chrome only for an explicitly approved browser run.",
    });
    return;
  }

  const releaseChromeLock = usesSystemGoogleChrome ? await acquireChromeLaunchLock() : () => {};
  const userDataDir = join(tmpdir(), `sapd-smoke-${Date.now()}`);
  mkdirSync(userDataDir, { recursive: true });

  const issues = [];
  let chrome = null;
  let ws = null;
  let send = null;
  try {
    chrome = spawn(chromePath, [
      "--headless=new",
      "--disable-gpu",
      "--disable-background-networking",
      "--disable-breakpad",
      "--disable-component-update",
      "--disable-crash-reporter",
      "--disable-default-apps",
      "--disable-extensions",
      "--no-first-run",
      "--no-default-browser-check",
      "--metrics-recording-only",
      `--user-data-dir=${userDataDir}`,
      `--remote-debugging-port=${port}`,
      baseUrl,
    ], { stdio: "ignore" });
    const target = await waitForTarget(port);
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", reject, { once: true });
    });
    ws.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.method === "Runtime.exceptionThrown") {
        issues.push({ type: "exception", text: message.params?.exceptionDetails?.text || "exception" });
      }
      if (message.method === "Log.entryAdded" && ["error", "warning"].includes(message.params?.entry?.level)) {
        issues.push({ type: message.params.entry.level, text: message.params.entry.text || "" });
      }
    });
    send = sendFactory(ws);
    const evaluate = async (expression, awaitPromise = false) => {
      let result;
      try {
        result = await send("Runtime.evaluate", { expression, awaitPromise, returnByValue: true });
      } catch (error) {
        if (!/Execution context was destroyed/i.test(error.message)) throw error;
        await sleep(400);
        result = await send("Runtime.evaluate", { expression, awaitPromise, returnByValue: true });
      }
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || "Runtime.evaluate failed");
      return result.result.value;
    };

    await send("Page.enable");
    await send("Runtime.enable");
    await send("Log.enable");
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    if (workspaceStateJson) {
      await evaluate(`(() => {
        window.localStorage.setItem('sapd:workspace-state:v1', ${JSON.stringify(workspaceStateJson)});
        return true;
      })()`);
      await send("Page.navigate", { url: baseUrl });
      await sleep(200);
    }
    await evaluate(`new Promise((resolve) => {
      if (document.readyState === "complete") {
        resolve(true);
        return;
      }
      const done = () => resolve(true);
      window.addEventListener("load", done, { once: true });
      setTimeout(done, 6000);
    })`, true);
    await evaluate(`(async () => {
      for (let i = 0; i < 30; i += 1) {
        if (typeof activateRoute === "function" && typeof setActiveView === "function") return true;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      return false;
    })()`, true);
    await evaluate(`(async () => {
      for (let i = 0; i < 60; i += 1) {
        if (document.body.dataset.activeView) return true;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      return false;
    })()`, true);
    if (route) {
      await evaluate(`(async () => {
        if (typeof activateRoute === "function") await activateRoute(${JSON.stringify(route)});
      })()`, true);
    } else {
      await evaluate(`(async () => {
        if (typeof setActiveView === "function") await setActiveView(${JSON.stringify(view)});
      })()`, true);
    }
    if (pageName === "standards") {
      await evaluate(`document.querySelector('[data-source-page="standards"]')?.click?.();`);
    }
    const expectedView = expectedViewFor(pageName, route);
    await evaluate(`(async () => {
      for (let i = 0; i < 30; i += 1) {
        if ((document.body.dataset.activeView || "") === ${JSON.stringify(expectedView)}) return true;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      return false;
    })()`, true);
    if (guideExpectation) {
      await evaluate(`(async () => {
        const waitFrame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        for (let i = 0; i < 30; i += 1) {
          if (document.querySelectorAll('.guide-thumb').length === ${guideExpectation.thumbs}) break;
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        const rail = document.querySelector('#contentNavList');
        if (rail) rail.scrollTop = Math.floor((rail.scrollHeight - rail.clientHeight) * 0.45);
        const beforeClickScrollTop = rail?.scrollTop || 0;
        const stageBeforeClick = document.querySelector('.guide-slide-stage');
        document.querySelector('[data-content-slide-index="20"]')?.click();
        await waitFrame();
        const afterClickScrollTop = rail?.scrollTop || 0;
        const afterClickPage = document.querySelector('.guide-slide-page')?.textContent || '';
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        await waitFrame();
        const styleValue = (selector, property) => {
          const element = document.querySelector(selector);
          return element ? getComputedStyle(element)[property] : '';
        };
        window.__sapdGuideInteractionProbe = {
          beforeClickScrollTop,
          afterClickScrollTop,
          clickScrollPreserved: beforeClickScrollTop > 0 && Math.abs(afterClickScrollTop - beforeClickScrollTop) <= 2,
          stagePreservedAfterClick: stageBeforeClick === document.querySelector('.guide-slide-stage'),
          afterClickPage,
          afterKeyPage: document.querySelector('.guide-slide-page')?.textContent || '',
          overlayOpacityBeforeHover: styleValue('.guide-slide-controls', 'opacity'),
          activeThumbText: document.querySelector('.guide-thumb.active span')?.textContent || '',
          navTitle: document.querySelector('#contentNavTitle')?.textContent || '',
          navTitleTextAlign: styleValue('#contentNavTitle', 'textAlign'),
          navHeadJustify: styleValue('.content-nav-pane > .pane-head', 'justifyContent')
        };
      })()`, true);
      const stagePoint = await evaluate(`(() => {
        const rect = document.querySelector('.guide-slide-stage')?.getBoundingClientRect();
        if (!rect) return null;
        return { x: rect.left + rect.width / 2, y: rect.bottom - 28 };
      })()`);
      if (stagePoint) {
        await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: stagePoint.x, y: stagePoint.y });
        await sleep(260);
        const hoverState = await evaluate(`(() => {
          const controls = document.querySelector('.guide-slide-controls');
          return {
            opacity: controls ? getComputedStyle(controls).opacity : '',
            pointerEvents: controls ? getComputedStyle(controls).pointerEvents : '',
            pageText: document.querySelector('.guide-slide-page')?.textContent || ''
          };
        })()`);
        const stageCenter = await evaluate(`(() => {
          const rect = document.querySelector('.guide-slide-stage')?.getBoundingClientRect();
          if (!rect) return null;
          return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        })()`);
        if (stageCenter) await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: stageCenter.x, y: stageCenter.y });
        await sleep(180);
        const leaveToSlideState = await evaluate(`(() => {
          const controls = document.querySelector('.guide-slide-controls');
          return {
            opacity: controls ? getComputedStyle(controls).opacity : '',
            pointerEvents: controls ? getComputedStyle(controls).pointerEvents : ''
          };
        })()`);
        await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 12, y: 12 });
        await sleep(180);
        await evaluate(`(() => {
          const controls = document.querySelector('.guide-slide-controls');
          window.__sapdGuideInteractionProbe = {
            ...(window.__sapdGuideInteractionProbe || {}),
            overlayOpacityAfterHover: ${JSON.stringify(hoverState.opacity)},
            overlayPointerEventsAfterHover: ${JSON.stringify(hoverState.pointerEvents)},
            overlayPageText: ${JSON.stringify(hoverState.pageText)},
            overlayOpacityAfterMoveToSlide: ${JSON.stringify(leaveToSlideState.opacity)},
            overlayPointerEventsAfterMoveToSlide: ${JSON.stringify(leaveToSlideState.pointerEvents)},
            overlayOpacityAfterLeave: controls ? getComputedStyle(controls).opacity : '',
            overlayPointerEventsAfterLeave: controls ? getComputedStyle(controls).pointerEvents : ''
          };
        })()`);
        const nextButtonPoint = await evaluate(`(() => {
          const button = document.querySelector('[data-content-slide-step="1"]');
          const rect = button?.getBoundingClientRect();
          if (!button || button.disabled || !rect) return null;
          return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        })()`);
        if (nextButtonPoint) {
          await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: nextButtonPoint.x, y: nextButtonPoint.y });
          await send("Input.dispatchMouseEvent", { type: "mousePressed", x: nextButtonPoint.x, y: nextButtonPoint.y, button: "left", clickCount: 1 });
          await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: nextButtonPoint.x, y: nextButtonPoint.y, button: "left", clickCount: 1 });
          await sleep(260);
          await evaluate(`(() => {
            window.__sapdGuideInteractionProbe = {
              ...(window.__sapdGuideInteractionProbe || {}),
              afterPointerClickPage: document.querySelector('.guide-slide-page')?.textContent || '',
              activeThumbAfterPointerClick: document.querySelector('.guide-thumb.active span')?.textContent || ''
            };
          })()`);
        }
      }
    }
    if (maintenanceSearch) {
      await evaluate(`(async () => {
        const search = ${JSON.stringify(maintenanceSearch)};
        const waitFrame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        for (let i = 0; i < 30; i += 1) {
          const input = [...document.querySelectorAll('input')]
            .find((item) => /搜索/.test(item.getAttribute('placeholder') || '') && item.offsetParent !== null);
          if (input) {
            input.focus();
            input.value = search;
            input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: search }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            await waitFrame();
            window.__sapdMaintenanceSearchProbe = {
              search,
              placeholder: input.getAttribute('placeholder') || '',
              value: input.value
            };
            return true;
          }
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        window.__sapdMaintenanceSearchProbe = { search, missingInput: true };
        return false;
      })()`, true);
    }
    if (pageName === "search") {
      await evaluate(`(async () => {
        const route = ${JSON.stringify(route || "/search?q=密码")};
        const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        const waitFrame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const normalize = (value) => String(value || "").replace(/\\s+/g, " ").trim();
        const queryFromRoute = (() => {
          const rawQuery = route.includes("?") ? route.slice(route.indexOf("?") + 1) : "";
          return new URLSearchParams(rawQuery).get("q") || "";
        })();
        const waitForRows = async () => {
          for (let i = 0; i < 50; i += 1) {
            const rows = [...document.querySelectorAll("[data-search-page-result]")].filter((item) => item.offsetParent !== null);
            if (rows.length) return rows;
            await wait(100);
          }
          return [];
        };
        const waitForActivation = async (beforeHref) => {
          for (let i = 0; i < 40; i += 1) {
            const activeView = document.body.dataset.activeView || "";
            const highlighted = Boolean(document.querySelector(".global-search-target-highlight, .page-search-target-highlight, .annotation-active-highlight"));
            if (activeView !== "search" || location.href !== beforeHref || highlighted) {
              return { activeView, href: location.href, highlighted };
            }
            await wait(100);
          }
          return { activeView: document.body.dataset.activeView || "", href: location.href, highlighted: false };
        };
        const visibleKeyForRow = (row) => {
          const type = normalize(row.querySelector(".global-search-page-row-type")?.textContent);
          const title = normalize(row.querySelector(".global-search-page-row-main strong")?.textContent);
          const meta = normalize(row.querySelector(".global-search-page-row-main small")?.textContent);
          const path = normalize(row.querySelector(".global-search-page-row-main em")?.textContent);
          return [type, title, meta, path].filter(Boolean).join("::");
        };
        const workspace = document.querySelector("#searchWorkspace");
        const resultList = document.querySelector(".global-search-page-list");
        const rows = await waitForRows();
        const visibleKeys = rows.map(visibleKeyForRow).filter(Boolean);
        const duplicateVisibleKeys = [...visibleKeys.reduce((map, key) => map.set(key, (map.get(key) || 0) + 1), new Map()).entries()]
          .filter(([, count]) => count > 1)
          .map(([key, count]) => ({ key, count }));
        const beforeScrollTop = workspace?.scrollTop || 0;
        if (workspace) workspace.scrollTop = workspace.scrollHeight;
        const listBeforeScrollTop = resultList?.scrollTop || 0;
        if (resultList) resultList.scrollTop = resultList.scrollHeight;
        await waitFrame();
        const afterScrollTop = workspace?.scrollTop || 0;
        const listAfterScrollTop = resultList?.scrollTop || 0;

        const probe = {
          route,
          rowCount: rows.length,
          duplicateVisibleKeys,
          workspaceClientHeight: workspace?.clientHeight || 0,
          workspaceScrollHeight: workspace?.scrollHeight || 0,
          beforeScrollTop,
          afterScrollTop,
          workspaceNeedsScroll: Boolean(workspace && workspace.scrollHeight > workspace.clientHeight + 1),
          workspaceScrollOk: Boolean(!workspace || workspace.scrollHeight <= workspace.clientHeight + 1 || afterScrollTop > beforeScrollTop),
          listClientHeight: resultList?.clientHeight || 0,
          listScrollHeight: resultList?.scrollHeight || 0,
          listBeforeScrollTop,
          listAfterScrollTop,
          listNeedsScroll: Boolean(resultList && resultList.scrollHeight > resultList.clientHeight + 1),
          listScrollOk: Boolean(!resultList || resultList.scrollHeight <= resultList.clientHeight + 1 || listAfterScrollTop > listBeforeScrollTop),
          actionButtonCount: document.querySelectorAll("[data-search-page-open-result], .global-search-page-row-action").length,
          rowClickActivated: false,
          rowClickTarget: "",
        };

        if (typeof openGlobalSearchPage === "function") {
          await openGlobalSearchPage(queryFromRoute || route, { replace: true });
          await waitForRows();
          await waitFrame();
        } else if (typeof activateRoute === "function") {
          await activateRoute(route);
          await waitForRows();
          await waitFrame();
        }
        const rowsAfterButton = await waitForRows();
        if (rowsAfterButton[0]) {
          probe.rowClickTarget = normalize(rowsAfterButton[0].querySelector(".global-search-page-row-main strong")?.textContent);
          const beforeHref = location.href;
          rowsAfterButton[0].dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
          const rowResult = await waitForActivation(beforeHref);
          probe.rowClickActivated = rowResult.activeView !== "search" || rowResult.href !== beforeHref || rowResult.highlighted;
          probe.rowClickResult = rowResult;
        }

        if (typeof openGlobalSearchPage === "function") {
          await openGlobalSearchPage(queryFromRoute || route, { replace: true });
          await waitForRows();
          await waitFrame();
        }
        window.__sapdSearchPageProbe = probe;
        return probe;
      })()`, true);
    }
    await sleep(800);

    const metrics = await evaluate(`(() => {
      const workspace = document.querySelector('.workspace-stage');
      const tooltipTrigger = document.querySelector('.standard-tooltip-chip[data-tooltip]');
      let tooltipProbe = {
        trigger: Boolean(tooltipTrigger),
        visible: 0,
        total: document.querySelectorAll('.floating-standard-tooltip').length
      };
      if (tooltipTrigger) {
        tooltipTrigger.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
        tooltipTrigger.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        tooltipProbe = {
          trigger: true,
          visible: [...document.querySelectorAll('.floating-standard-tooltip')].filter((item) => !item.hidden && getComputedStyle(item).display !== 'none').length,
          total: document.querySelectorAll('.floating-standard-tooltip').length
        };
        tooltipTrigger.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body }));
        tooltipTrigger.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      }
      const resourceEntries = performance.getEntriesByType('resource');
      const performanceSummary = (() => {
        const nav = performance.getEntriesByType('navigation')[0];
        const byType = {};
        resourceEntries.forEach((entry) => {
          const type = entry.initiatorType || 'other';
          byType[type] ||= { count: 0, durationMs: 0, transferKb: 0 };
          byType[type].count += 1;
          byType[type].durationMs += entry.duration || 0;
          byType[type].transferKb += entry.transferSize || 0;
        });
        Object.values(byType).forEach((item) => {
          item.durationMs = Math.round(item.durationMs);
          item.transferKb = Math.round(item.transferKb / 1024);
        });
        return {
          navigationMs: nav ? Math.round(nav.duration) : 0,
          domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd - nav.startTime) : 0,
          loadEventMs: nav ? Math.round(nav.loadEventEnd - nav.startTime) : 0,
          resourceCount: resourceEntries.length,
          totalTransferKb: Math.round(resourceEntries.reduce((sum, entry) => sum + (entry.transferSize || 0), 0) / 1024),
          byType,
          slowResources: resourceEntries
            .map((entry) => ({
              name: entry.name.replace(location.origin, ''),
              type: entry.initiatorType || 'other',
              durationMs: Math.round(entry.duration || 0),
              transferKb: Math.round((entry.transferSize || 0) / 1024)
            }))
            .sort((a, b) => b.durationMs - a.durationMs)
            .slice(0, 8)
        };
      })();
      return {
        activeView: document.body.dataset.activeView || '',
        title: document.title,
        bodyOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        workspaceOverflowX: workspace ? workspace.scrollWidth - workspace.clientWidth : null,
        capabilityMap: Boolean(document.querySelector('.capability-local-relation-map, .relation-network-graph')),
        capabilityDetailText: document.querySelector('#detail')?.textContent?.replace(/\\s+/g, ' ').trim().slice(0, 180) || '',
        capabilityControlProbe: (() => {
          const control = document.querySelector('#capabilityViewControls');
          const labels = [...document.querySelectorAll('#capabilityViewControls .relation-view-tab')];
          const rectOf = (item) => {
            const rect = item?.getBoundingClientRect?.();
            return rect
              ? {
                  left: Math.round(rect.left),
                  top: Math.round(rect.top),
                  width: Math.round(rect.width),
                  height: Math.round(rect.height),
                }
              : null;
          };
          return {
            present: Boolean(control),
            text: control?.textContent?.replace(/\\s+/g, ' ').trim() || '',
            labels: labels.map((item) => item.textContent.replace(/\\s+/g, ' ').trim()),
            visibleCount: labels.filter((item) => {
              const rect = item.getBoundingClientRect();
              const style = getComputedStyle(item);
              return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
            }).length,
            controlRect: rectOf(control),
            labelRects: labels.map(rectOf),
            searchRect: rectOf(document.querySelector('.capability-workbench-tools')),
          };
        })(),
        capabilityVisualContract: (() => {
          const titleHead = document.querySelector('#capabilityWorkspace .capability-workbench-head');
          const surface = document.querySelector('#capabilityWorkspace .capability-workspace-surface');
          const control = document.querySelector('#capabilityWorkspace .capability-workspace-control');
          const canvas = document.querySelector('#capabilityWorkspace .preview-relation-stage');
          const titleRect = titleHead?.getBoundingClientRect?.();
          const surfaceRect = surface?.getBoundingClientRect?.();
          return {
            titleOutsideSurface: Boolean(titleHead && surface && !surface.contains(titleHead)),
            titleAboveSurface: Boolean(titleRect && surfaceRect && titleRect.bottom <= surfaceRect.top + 1),
            controlInsideSurface: Boolean(control && surface?.contains(control)),
            surfaceRadius: Number.parseFloat(surface ? getComputedStyle(surface).borderTopLeftRadius : '0') || 0,
            canvasRadius: Number.parseFloat(canvas ? getComputedStyle(canvas).borderTopLeftRadius : '0') || 0
          };
        })(),
        capabilityManagementChipProbe: (() => {
          const chips = [...document.querySelectorAll('.original-matrix-panel .management-mapping-section .function-layer-bucket em span')]
            .filter((item) => item.offsetParent !== null);
          return {
            count: chips.length,
            sample: chips.slice(0, 8).map((item) => item.textContent.replace(/\\s+/g, ' ').trim()),
            truncated: chips.some((item) => item.scrollWidth > item.clientWidth + 1 || getComputedStyle(item).textOverflow === 'ellipsis' || getComputedStyle(item).whiteSpace === 'nowrap'),
            copyable: chips.every((item) => getComputedStyle(item).userSelect !== 'none' && item.dataset.copyText === item.textContent.trim()),
          };
        })(),
        capabilityActiveTreeRow: (() => {
          const row = document.querySelector('#tree .tree-row.active');
          return row
            ? {
                id: row.dataset.capabilityId || '',
                level: row.querySelector('.node-level-label')?.textContent?.trim() || '',
                code: row.querySelector('.node-code')?.textContent?.trim() || '',
                title: row.querySelector('.node-title')?.textContent?.trim() || ''
              }
            : null;
        })(),
        userObjectActionsProbe: (() => {
          const actions = [...document.querySelectorAll('.user-object-actions')]
            .filter((item) => item.offsetParent !== null);
          return {
            count: actions.length,
            sampleTargets: actions.slice(0, 4).map((item) => item.dataset.userTarget || ''),
            statuses: actions.slice(0, 4).map((item) => item.querySelector('.user-action-status')?.textContent?.replace(/\\s+/g, ' ').trim() || ''),
            noteOpen: actions.some((item) => Boolean(item.querySelector('.user-action-note-panel')))
          };
        })(),
        userAnnotationDrawerProbe: (() => {
          const drawer = document.querySelector('.user-annotation-drawer');
          const tab = drawer?.querySelector('[data-annotation-drawer-toggle]');
          const shouldProbe = ${expectUserActions ? "true" : "false"};
          const oldHorizontalActions = [...document.querySelectorAll('.user-object-actions')]
            .filter((item) => item.offsetParent !== null);
          const beforeWidth = document.querySelector('.workspace-stage, #sourceList, #contentWorkspace, #detail')?.getBoundingClientRect?.().width || 0;
          if (!shouldProbe) {
            const tabRect = tab?.getBoundingClientRect?.();
            return {
              present: Boolean(drawer),
              tabVisible: Boolean(tab && tabRect?.width > 0 && tabRect?.height > 0),
              open: Boolean(drawer?.classList.contains('is-open')),
              panelVisible: false,
              title: drawer?.querySelector('.annotation-drawer-header h2')?.textContent?.replace(/\\s+/g, ' ').trim() || '',
              context: '',
              oldHorizontalCount: oldHorizontalActions.length,
              workspaceWidthDelta: 0
            };
          }
          tab?.click?.();
          const nextDrawer = document.querySelector('.user-annotation-drawer');
          const nextTab = nextDrawer?.querySelector('[data-annotation-drawer-toggle]');
          const panel = nextDrawer?.querySelector('.annotation-drawer-panel');
          const tabRect = nextTab?.getBoundingClientRect?.();
          const panelRect = panel?.getBoundingClientRect?.();
          const afterWidth = document.querySelector('.workspace-stage, #sourceList, #contentWorkspace, #detail')?.getBoundingClientRect?.().width || 0;
          const probe = {
            present: Boolean(nextDrawer),
            tabVisible: Boolean(nextTab && tabRect?.width > 0 && tabRect?.height > 0),
            open: Boolean(nextDrawer?.classList.contains('is-open')),
            panelVisible: Boolean(panel && panelRect?.width > 0 && panelRect?.height > 0),
            title: nextDrawer?.querySelector('.annotation-drawer-header h2')?.textContent?.replace(/\\s+/g, ' ').trim() || '',
            context: nextDrawer?.querySelector('.annotation-context-box')?.textContent?.replace(/\\s+/g, ' ').trim() || '',
            oldHorizontalCount: oldHorizontalActions.length,
            workspaceWidthDelta: Math.round(afterWidth - beforeWidth)
          };
          if (probe.open) nextTab?.click?.();
          return probe;
        })(),
        standardTable: Boolean(document.querySelector('.standard-framework-table, .standard-framework-page')),
        standardGroupRows: document.querySelectorAll('.standard-framework-table .standard-group-row').length,
        standardDataRows: document.querySelectorAll('.standard-framework-table .standard-group-detail, .standard-framework-table .maintenance-data-row').length,
        standardHeaderCells: document.querySelectorAll('.standard-framework-table thead th').length,
        standardColumnHeaders: [...document.querySelectorAll('.standard-framework-table thead th')].map((item) => item.dataset.column || item.textContent.trim()),
        standardHeaderCenterAligned: [...document.querySelectorAll('.standard-framework-table thead th')].every((item) => {
          const style = getComputedStyle(item);
          return style.textAlign === 'center' && style.verticalAlign === 'middle';
        }),
        standardHeaderEmphasis: (() => {
          const headers = [...document.querySelectorAll('.standard-framework-table thead th')];
          return {
            count: headers.length,
            minFontSize: headers.length ? Math.min(...headers.map((item) => Number.parseFloat(getComputedStyle(item).fontSize))) : 0,
            minFontWeight: headers.length ? Math.min(...headers.map((item) => Number.parseInt(getComputedStyle(item).fontWeight, 10) || 0)) : 0
          };
        })(),
        standardDescriptionAligned: (() => {
          const cells = [...document.querySelectorAll('.standard-framework-table td.standard-column-control-description')].filter((item) => item.offsetParent !== null);
          return {
            count: cells.length,
            leftAligned: cells.every((item) => getComputedStyle(item).textAlign === 'left'),
            middleAligned: cells.every((item) => getComputedStyle(item).verticalAlign === 'middle')
          };
        })(),
        standardRelatedColumnMaxWidth: (() => {
          const cells = [...document.querySelectorAll('.standard-framework-table .standard-column-related-focus')].filter((item) => item.offsetParent !== null);
          if (!cells.length) return 0;
          return Math.round(Math.max(...cells.map((item) => item.getBoundingClientRect().width)));
        })(),
        standardSecurityFunctionValues: [...document.querySelectorAll('.standard-framework-table td[data-column="安全功能"]')]
          .filter((item) => item.offsetParent !== null)
          .map((item) => item.textContent.replace(/\\s+/g, ' ').trim())
          .slice(0, 20),
        maintenanceTable: Boolean(document.querySelector('#maintenanceWorkspace .maintenance-data-table, #maintenanceWorkspace .matrix-table, #maintenanceWorkspace .maintenance-table')),
        maintenanceHeaderEmphasis: (() => {
          const headers = [...document.querySelectorAll('#maintenanceWorkspace .maintenance-data-table thead th, #maintenanceWorkspace .matrix-table thead th, #maintenanceWorkspace .maintenance-table thead th')]
            .filter((item) => item.offsetParent !== null);
          return {
            count: headers.length,
            minFontSize: headers.length ? Math.min(...headers.map((item) => Number.parseFloat(getComputedStyle(item).fontSize))) : 0,
            minFontWeight: headers.length ? Math.min(...headers.map((item) => Number.parseInt(getComputedStyle(item).fontWeight, 10) || 0)) : 0,
            centered: headers.every((item) => {
              const style = getComputedStyle(item);
              return style.textAlign === 'center' && style.verticalAlign === 'middle';
            })
          };
        })(),
        technicalServiceOwnershipProbe: (() => {
          const paths = [...document.querySelectorAll('.technical-service-maintenance-table .service-ownership-path')]
            .filter((item) => item.offsetParent !== null);
          const values = paths.map((item) => item.textContent.replace(/\\s+/g, ' ').trim()).filter(Boolean);
          const textNodes = paths.flatMap((path) => [...path.querySelectorAll('.service-ownership-line strong')]);
          return {
            search: window.__sapdMaintenanceSearchProbe || null,
            pathCount: paths.length,
            visibleDetailRows: [...document.querySelectorAll('.technical-service-maintenance-table .standard-group-detail')]
              .filter((item) => item.offsetParent !== null && !item.hidden).length,
            sample: values.slice(0, 8),
            truncated: textNodes.some((item) => item.scrollWidth > item.clientWidth + 1 && getComputedStyle(item).whiteSpace === 'nowrap'),
            copyable: paths.every((item) => item.dataset.copyText && getComputedStyle(item).userSelect !== 'none')
          };
        })(),
        environmentTree: Boolean(document.querySelector('.environment-tree')),
        environmentBasemap: Boolean(document.querySelector('.environment-basemap-lab-shell')),
        environmentBasemapVisualContract: (() => {
          const pane = document.querySelector('.environment-detail-pane');
          const relationRoot = document.querySelector('.environment-relation-map.environment-tabbed-map');
          const mappingWorkbench = document.querySelector('.environment-mapping-workbench');
          const main = document.querySelector('.environment-basemap-lab-main');
          const toolbar = document.querySelector('.environment-basemap-lab-toolbar');
          const paneStyle = pane ? getComputedStyle(pane) : null;
          const relationStyle = relationRoot ? getComputedStyle(relationRoot) : null;
          const mappingStyle = mappingWorkbench ? getComputedStyle(mappingWorkbench) : null;
          const mainStyle = main ? getComputedStyle(main) : null;
          return {
            paneRadius: Number.parseFloat(paneStyle?.borderTopLeftRadius || '0') || 0,
            paneBorderWidth: Number.parseFloat(paneStyle?.borderTopWidth || '0') || 0,
            paneOverflowHidden: paneStyle?.overflow === 'hidden',
            relationRadius: Number.parseFloat(relationStyle?.borderTopLeftRadius || '0') || 0,
            relationBorderWidth: Number.parseFloat(relationStyle?.borderTopWidth || '0') || 0,
            mappingPresent: Boolean(mappingWorkbench),
            mappingRadius: Number.parseFloat(mappingStyle?.borderTopLeftRadius || '0') || 0,
            mappingBorderWidth: Number.parseFloat(mappingStyle?.borderTopWidth || '0') || 0,
            mainRadius: Number.parseFloat(mainStyle?.borderTopLeftRadius || '0') || 0,
            mainBorderWidth: Number.parseFloat(mainStyle?.borderTopWidth || '0') || 0,
            mainOverflowHidden: mainStyle?.overflow === 'hidden',
            toolbarInsideMain: Boolean(main && toolbar && main.contains(toolbar))
          };
        })(),
        lifecycleLane: Boolean(document.querySelector('.lifecycle-lane')),
        guideSlidePlayer: Boolean(document.querySelector('.guide-slide-player')),
        guideToolbarPresent: Boolean(document.querySelector('.guide-slide-toolbar')),
        pageHeaderActionButtons: document.querySelectorAll('#appPageHeader .page-header-actions button').length,
        guideThumbs: document.querySelectorAll('.guide-thumb').length,
          guideCurrentPage: document.querySelector('.guide-slide-page')?.textContent || '',
          guideImageLoaded: (document.querySelector('.guide-slide-stage img')?.naturalWidth || 0) > 0,
          guideStageAspectRatio: (() => {
            const rect = document.querySelector('.guide-slide-stage')?.getBoundingClientRect();
            return rect ? Number((rect.width / rect.height).toFixed(4)) : null;
          })(),
          guideStageViewportOverflow: (() => {
            const rect = document.querySelector('.guide-slide-stage')?.getBoundingClientRect();
            return rect ? rect.bottom - window.innerHeight : null;
          })(),
          guideStageBottomGap: (() => {
            const rect = document.querySelector('.guide-slide-stage')?.getBoundingClientRect();
            return rect ? Math.round(window.innerHeight - rect.bottom) : null;
          })(),
        guideImageBottomGap: (() => {
          const rect = document.querySelector('.guide-slide-stage img')?.getBoundingClientRect();
          return rect ? Math.round(window.innerHeight - rect.bottom) : null;
        })(),
        guideStageHasVerticalScroll: (() => {
          const stage = document.querySelector('.guide-slide-stage');
          return stage ? stage.scrollHeight > stage.clientHeight + 1 : null;
        })(),
        guideImageAspectRatio: (() => {
          const rect = document.querySelector('.guide-slide-stage img')?.getBoundingClientRect();
          return rect ? Number((rect.width / rect.height).toFixed(4)) : null;
        })(),
        guideInteractionProbe: window.__sapdGuideInteractionProbe || null,
        searchPageProbe: window.__sapdSearchPageProbe || null,
        emptyStateText: document.querySelector('.content-list .detail-empty')?.textContent?.replace(/\\s+/g, ' ').trim() || '',
        mappingDrawerOpen: document.querySelector('.mapping-detail-drawer')?.open ?? null,
        evidenceDrawerOpen: document.querySelector('.capability-evidence-drawer')?.open ?? null,
        routeFunctionReady: typeof activateRoute === "function",
        viewFunctionReady: typeof setActiveView === "function",
        tooltipProbe,
        performance: performanceSummary
      };
    })()`);
    const screenshot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    const screenshotPath = join(tmpdir(), `sapd-${screenshotName}-smoke.png`);
    writeFileSync(screenshotPath, Buffer.from(screenshot.data, "base64"));
    const blockingIssues = issues.filter(
      (issue) =>
        issue.type === "exception" ||
        (issue.type === "error" && !/favicon|File not found|Failed to load resource: the server responded with a status of 404/i.test(issue.text)),
    );
    const activeViewMismatch = expectedView && metrics.activeView !== expectedView;
    const pageExpectationFailed =
      activeViewMismatch ||
      (pageName === "standards" && !metrics.standardTable) ||
      (pageName === "standards" && !metrics.standardHeaderCenterAligned) ||
      (pageName === "capability-mapping" && (!metrics.capabilityControlProbe?.present || metrics.capabilityControlProbe.visibleCount < 2)) ||
      (pageName === "capability-mapping" &&
        (!metrics.capabilityVisualContract?.titleOutsideSurface ||
          !metrics.capabilityVisualContract?.titleAboveSurface ||
          !metrics.capabilityVisualContract?.controlInsideSurface ||
          metrics.capabilityVisualContract?.surfaceRadius < 26 ||
          metrics.capabilityVisualContract?.canvasRadius < 18)) ||
      (pageName === "standards" && metrics.standardHeaderEmphasis?.count > 0 && (metrics.standardHeaderEmphasis.minFontSize < 14 || metrics.standardHeaderEmphasis.minFontWeight < 800)) ||
      (pageName === "standards" &&
        metrics.standardDescriptionAligned?.count > 0 &&
        (!metrics.standardDescriptionAligned.leftAligned || !metrics.standardDescriptionAligned.middleAligned)) ||
      (pageName === "standards" && metrics.standardRelatedColumnMaxWidth > 210) ||
      (route === "/standards/cis-csc-v8" && metrics.standardSecurityFunctionValues.some((item) => /\b(?:Govern|Identify|Protect|Detect|Respond|Recover)\b/i.test(item))) ||
      (route.startsWith("/knowledge/") && !["/knowledge/hype-cycle", "/knowledge/others"].includes(route) && !metrics.maintenanceTable) ||
      (route.startsWith("/knowledge/") &&
        metrics.maintenanceTable &&
        (!metrics.maintenanceHeaderEmphasis.centered ||
          metrics.maintenanceHeaderEmphasis.minFontSize < 14 ||
          metrics.maintenanceHeaderEmphasis.minFontWeight < 800)) ||
      (maintenanceSearch &&
        route === "/knowledge/technical-services" &&
        (!metrics.technicalServiceOwnershipProbe?.pathCount || metrics.technicalServiceOwnershipProbe.truncated || !metrics.technicalServiceOwnershipProbe.copyable)) ||
      ((pageName === "capability" || pageName === "capabilities") && !metrics.capabilityMap) ||
      ((pageName === "capability" || pageName === "capabilities") &&
        metrics.capabilityManagementChipProbe?.count > 0 &&
        (metrics.capabilityManagementChipProbe.truncated || !metrics.capabilityManagementChipProbe.copyable)) ||
      (expectUserActions &&
        (!metrics.userAnnotationDrawerProbe?.present ||
          !metrics.userAnnotationDrawerProbe?.tabVisible ||
          !metrics.userAnnotationDrawerProbe?.open ||
          !metrics.userAnnotationDrawerProbe?.panelVisible ||
          metrics.userAnnotationDrawerProbe?.oldHorizontalCount !== 0 ||
          Math.abs(metrics.userAnnotationDrawerProbe?.workspaceWidthDelta || 0) > 2)) ||
      (pageName === "search" &&
        (!metrics.searchPageProbe?.rowCount ||
          metrics.searchPageProbe?.duplicateVisibleKeys?.length ||
          !metrics.searchPageProbe?.workspaceScrollOk ||
          !metrics.searchPageProbe?.listScrollOk ||
          metrics.searchPageProbe?.actionButtonCount !== 0 ||
          !metrics.searchPageProbe?.rowClickActivated)) ||
      (pageName === "environment" && !metrics.environmentTree && !metrics.environmentBasemap) ||
      (pageName === "environment" &&
        (metrics.environmentBasemapVisualContract?.paneRadius < 8 ||
          metrics.environmentBasemapVisualContract?.paneBorderWidth < 1 ||
          !metrics.environmentBasemapVisualContract?.paneOverflowHidden ||
          metrics.environmentBasemapVisualContract?.relationRadius !== 0 ||
          metrics.environmentBasemapVisualContract?.relationBorderWidth !== 0 ||
          (metrics.environmentBasemapVisualContract?.mappingPresent &&
            (metrics.environmentBasemapVisualContract?.mappingRadius !== 0 ||
              metrics.environmentBasemapVisualContract?.mappingBorderWidth !== 0)))) ||
      (pageName === "environment" && metrics.environmentBasemap &&
        (metrics.environmentBasemapVisualContract?.mainRadius !== 0 ||
          metrics.environmentBasemapVisualContract?.mainBorderWidth !== 0 ||
          !metrics.environmentBasemapVisualContract?.mainOverflowHidden ||
          !metrics.environmentBasemapVisualContract?.toolbarInsideMain)) ||
      ((pageName === "lifecycle" || pageName === "dev-lifecycle") && !metrics.lifecycleLane) ||
      (pageName === "content" && guideExpectation && !metrics.guideSlidePlayer) ||
      (pageName === "content" && guideExpectation && metrics.guideToolbarPresent) ||
      (pageName === "content" && guideExpectation && metrics.pageHeaderActionButtons !== 0) ||
      (pageName === "content" && guideExpectation && metrics.guideThumbs !== guideExpectation.thumbs) ||
      (pageName === "content" &&
        guideExpectation &&
        (!metrics.guideInteractionProbe?.clickScrollPreserved ||
          !metrics.guideInteractionProbe?.stagePreservedAfterClick ||
          metrics.guideInteractionProbe?.afterClickPage !== expectedGuidePage21 ||
          metrics.guideInteractionProbe?.afterKeyPage !== expectedGuidePage22 ||
          metrics.guideInteractionProbe?.afterPointerClickPage !== expectedGuidePage23 ||
          metrics.guideInteractionProbe?.activeThumbText !== "22" ||
          metrics.guideInteractionProbe?.activeThumbAfterPointerClick !== "23" ||
          metrics.guideInteractionProbe?.navTitle !== "幻灯片目录" ||
          metrics.guideInteractionProbe?.navTitleTextAlign !== "center" ||
          metrics.guideInteractionProbe?.navHeadJustify !== "center" ||
          Number(metrics.guideInteractionProbe?.overlayOpacityBeforeHover || 0) < 0.95 ||
          Number(metrics.guideInteractionProbe?.overlayOpacityAfterHover || 0) < 0.95 ||
          metrics.guideInteractionProbe?.overlayPointerEventsAfterHover !== "auto" ||
          metrics.guideInteractionProbe?.overlayPageText !== expectedGuidePage22 ||
          Number(metrics.guideInteractionProbe?.overlayOpacityAfterMoveToSlide || 0) < 0.95 ||
          Number(metrics.guideInteractionProbe?.overlayOpacityAfterLeave || 0) < 0.95 ||
          metrics.guideInteractionProbe?.overlayPointerEventsAfterLeave !== "auto" ||
          Math.abs((metrics.guideStageAspectRatio || 0) - 1.7778) > 0.02 ||
          Number(metrics.guideStageViewportOverflow || 0) > 4)) ||
      metrics.tooltipProbe?.visible > 1;
    const summary = {
      page: pageName,
      url: baseUrl,
      metrics,
      consoleIssues: blockingIssues.length,
      consoleIssueSample: blockingIssues.slice(0, 3),
      screenshot: screenshotPath,
      result: blockingIssues.length || metrics.bodyOverflowX > 2 || pageExpectationFailed ? "fail" : "pass",
    };
    console.log(JSON.stringify(summary, null, 2));
    process.exitCode = summary.result === "pass" ? 0 : 1;
  } finally {
    try {
      if (send) await send("Browser.close");
    } catch {
      // Fall back to process termination below when the DevTools socket is already closed.
    }
    if (chrome) {
      const gracefullyExited = await waitForProcessExit(chrome, 2500);
      if (!gracefullyExited) {
        try {
          chrome.kill("SIGTERM");
        } catch {
          // Process may have exited between the timeout and the signal.
        }
        const terminated = await waitForProcessExit(chrome, 1000);
        if (!terminated) {
          try {
            chrome.kill("SIGKILL");
          } catch {
            // Nothing more to do if the process is already gone.
          }
        }
      }
    }
    try {
      ws?.close?.();
    } catch {
      // Browser.close normally closes the socket first.
    }
    try {
      rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // Temporary profile cleanup is best effort only.
    }
    releaseChromeLock();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ result: "fail", error: error.message }, null, 2));
  process.exit(1);
});
