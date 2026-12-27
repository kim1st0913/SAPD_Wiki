"use strict";

// The source picker only receives identifiers belonging to the temporary fixture store.
const byId = id => document.getElementById(id);
const base = "/api/v1/agent-jobs";
const states = {
  awaiting_approval: "待确认", queued: "排队中", dispatching: "正在发送", running: "执行中",
  pending_review: "待复核", accepted_draft: "已保留草稿", rejected: "已退回",
  reconcile_queued: "等待核对", reconciling: "正在核对原任务",
  cancelling: "正在取消", cancelled: "已取消", unknown: "结果待核实",
  quarantined: "已隔离", failed: "执行失败", waiting_input: "待补充材料", waiting_auth: "待确认权限", expired: "已过期",
};
const targetName = key => ({ "acp-local": "ACP 本机进程", "a2a-loopback": "A2A 本机模拟服务" })[key] || key;
const jobs = new Map();
let header, sample, active, pending, before, busy = false, poll;
function line(parent, tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  parent.append(node);
  return node;
}
function notify(message, error = false) {
  byId("notice").textContent = message;
  byId("notice").classList.toggle("error", error);
}
async function request(url, body) {
  const options = { cache: "no-store", redirect: "error", mode: "same-origin", headers: { ...header } };
  if (body) {
    options.method = "POST";
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  const response = await fetch(url, options);
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error?.code || "HTTP " + response.status);
    error.status = response.status;
    error.rejected = response.status < 500;
    throw error;
  }
  return result;
}
function selected() {
  return (sample?.refs || []).filter((_, index) => byId("ref-" + index)?.checked);
}
function renderClaims(panel, result) {
  for (const claim of result.claims) line(panel, "p", claim.text + " 〔" + claim.refs.join("、") + "〕");
  for (const note of result.limitations) line(panel, "small", note);
}
function refusal(job) {
  const request = job?.pending;
  if (!job?.allowed_actions.includes("input") || request?.kind !== "permission") return null;
  const choices = request.options.filter(option => option.choice === "reject_once" && option.option_id);
  if (choices.length !== 1) return null;
  return {
    pending_id: request.pending_id, attempt_id: request.attempt_id, pending_digest: request.pending_digest,
    option_id: choices[0].option_id, choice: "reject_once",
  };
}
function supplement(job) {
  const request = job?.pending;
  if (job?.target_profile_id !== "a2a-loopback" || job.state !== "waiting_input" ||
      !job.allowed_actions.includes("input") || request?.kind !== "evidence" ||
      request.options.length !== 1) return null;
  const { choice, input_id } = request.options[0];
  if (choice !== "provide" || !input_id || !job.preview.evidence.some(row => row.id === input_id)) return null;
  return { choice, input_id, attempt_id: request.attempt_id,
    pending_id: request.pending_id, pending_digest: request.pending_digest };
}
function controls() {
  const job = jobs.get(active);
  const locked = busy || Boolean(pending);
  for (const el of document.querySelectorAll("button, input, select")) el.disabled = locked;
  byId("create").disabled = locked || !selected().length;
  byId("target").disabled = locked || !sample;
  byId("retry").hidden = !pending;
  byId("retry").disabled = busy;
  byId("refresh").hidden = !job;
  const allowed = key => job?.allowed_actions?.includes(key);
  byId("reconcile").hidden = !allowed("reconcile");
  byId("approve").hidden = !allowed("approve");
  byId("deny").hidden = !refusal(job);
  const proof = supplement(job);
  byId("provide").hidden = !proof;
  if (proof) byId("provide").textContent = "确认补充已列出的证据 " + proof.input_id;
  byId("earlier").hidden = !before;
  byId("earlier").disabled = locked || ["queued", "dispatching", "running", "cancelling", "reconcile_queued", "reconciling"].includes(job?.state);
  byId("cancel").hidden = !allowed("cancel");
  byId("review").hidden = !allowed("review") || job.operation !== "draft";
  byId("review").textContent = "预览复核任务 · " + targetName(byId("target").value);
  byId("accept").hidden = byId("reject").hidden = !allowed("review");
}
function renderList() {
  const list = byId("jobs");
  list.replaceChildren();
  if (!jobs.size) line(list, "p", "还没有创建任务。");
  for (const [id, saved] of jobs) {
    const label = (saved.operation === "review" ? "复核" : "起草") + " · " + (states[saved.state] || saved.state);
    const button = line(list, "button", label + " · " + targetName(saved.target_profile_id) + " · " + id.slice(-6));
    button.setAttribute("aria-current", String(id === active));
    button.onclick = () => readJob(id);
  }
}
async function loadEarlier() {
  if (busy || pending) return;
  busy = true;
  controls();
  try {
    const { data } = await request(base + "/recent" + (before ? "?before=" + encodeURIComponent(before) : ""));
    for (const row of data.items) {
      if (!jobs.has(row.job_id)) jobs.set(row.job_id, row);
    }
    before = data.next_before;
    renderList();
  } catch (error) {
    notify("任务列表读取失败，请刷新页面。" + error.message, true);
  } finally {
    busy = false;
    controls();
  }
}
function render(job) {
  const panel = byId("current");
  const history = byId("history");
  panel.replaceChildren();
  history.replaceChildren();
  renderList();
  byId("state").textContent = states[job.state] || job.state;
  line(panel, "h3", targetName(job.target_profile_id) + " · " + job.job_id.slice(-6) + " · 修订 " + job.revision);
  if (job.target && job.expires_at) {
    const expires = new Date(job.expires_at).toLocaleString("zh-CN", { hour12: false });
    line(panel, "small", job.target.protocol + " · 仅限本机合成材料 · 授权截止 " + expires);
    if (job.parent_job_id) line(panel, "small", " · 原草稿 " + job.parent_job_id.slice(-6));
  }
  line(panel, "p", (job.operation === "review" ? "复核现有草稿。" : "起草分析。") + job.preview.instruction);
  for (const row of job.preview.evidence) {
    line(panel, "h3", "证据 " + row.id);
    line(panel, "p", row.text);
    const source = job.sources.find(s => s.id === row.id);
    line(panel, "small", ["合成材料", source?.location, source?.canonical_ref, source?.source_ref].filter(Boolean).join(" · "));
  }
  if (job.preview.draft) {
    line(panel, "h3", "一并提交给复核方的草稿");
    renderClaims(panel, job.preview.draft);
  }
  if (job.result) {
    line(panel, "h3", job.operation === "review" ? "复核意见" : "草稿内容");
    renderClaims(panel, job.result);
  }
  line(history, "h3", "任务记录");
  const timeline = history.appendChild(document.createElement("ol"));
  for (const event of job.events.items) line(timeline, "li", (states[event.state] || event.state) + (event.reason_code ? " · " + event.reason_code : ""));
  const messages = {
    awaiting_approval: "请核对执行方和将要发送的证据。确认后才会执行。",
    pending_review: job.operation === "review" ? "请核对复核意见，再决定是否保留。" : "请核对草稿与引用。可切换左侧执行方，另建复核任务。",
    accepted_draft: "草稿已保存在本次临时任务中，未写入知识库、项目评分或正式报告。",
    unknown: job.allowed_actions.includes("reconcile")
      ? "已取得对端任务号，暂未读到结果。可向原执行方查询这项任务，不会重新提交材料。"
      : "当前无法确认原任务结果。只能查看本机记录，请勿重复发送。",
    waiting_input: refusal(job) ? "测试进程请求额外权限。可拒绝后继续，或取消任务。" :
      supplement(job) ? "对端请求再次提交已列出的证据。请核对编号和内容，再决定是否补充。" : "无法确认补充范围，可取消任务。",
    waiting_auth: "本测试页不授权访问其他服务。请取消任务。",
    quarantined: "返回内容未通过校验，已隔离。",
  };
  if (job.blocked_reason) {
    notify("原任务的执行方、期限、材料或回执未通过核验。请核对记录。" + job.blocked_reason, true);
  } else {
    notify(messages[job.state] || ("当前状态为" + (states[job.state] || job.state) + "。"));
  }
}
function selectJob(data, expectedId) {
  if (!data?.job_id || (expectedId && data.job_id !== expectedId)) throw new Error("任务身份不一致");
  active = data.job_id;
  jobs.set(active, data);
  render(data);
  if (["queued", "dispatching", "running", "cancelling", "reconcile_queued", "reconciling"].includes(data.state)) {
    poll = setTimeout(() => readJob(data.job_id), 600);
  }
}
function clearSelection() {
  active = undefined;
  renderList();
  byId("state").textContent = "待选择";
  byId("current").replaceChildren();
  byId("history").replaceChildren();
}
async function latest(id) {
  const { data } = await request(base + "/" + encodeURIComponent(id) + "?after_seq=0");
  selectJob(data, id);
}
async function run(url, body, expectedId) {
  if (busy) return;
  clearTimeout(poll);
  busy = true;
  controls();
  try {
    if (!body) {
      await latest(expectedId);
      return;
    }
    const { data } = await request(url, body);
    if (!data?.job_id || (expectedId && data.job_id !== expectedId)) throw new Error("任务身份不一致");
    // A repeated request returns the original receipt, possibly many revisions behind.
    if (pending) await latest(data.job_id);
    else selectJob(data, expectedId);
    pending = null;
  } catch (error) {
    pending = body && !error.rejected ? { url, body, expectedId } : null;
    if (pending) {
      notify("未获取最新回执。重试沿用同一请求编号，避免重复委派。", true);
      return;
    }
    clearSelection();
    const original = expectedId || body?.parent_job_id;
    if (error.status === 409 && original) {
      try {
        await latest(original);
        notify("操作未执行，已读取原任务的最新状态。请核对后再决定。" + error.message, true);
        return;
      } catch {
        clearSelection();
      }
    }
    notify("操作未完成，请重新选择任务或刷新页面。" + error.message, true);
  } finally {
    busy = false;
    controls();
  }
}
function readJob(id) {
  return run(null, null, id);
}
function create(parent) {
  const refs = parent
    ? parent.sources.map(({ canonical_ref, source_ref }) => ({ canonical_ref, source_ref }))
    : selected();
  if (!refs.length) return;
  const payload = {
    request_id: crypto.randomUUID(), operation: parent ? "review" : "draft",
    target_profile_id: byId("target").value, knowledge_version: sample.knowledge_version, refs,
  };
  if (parent) payload.parent_job_id = parent.job_id;
  return run(base, payload);
}
function change(action, decision) {
  const job = jobs.get(active);
  if (!job || !job.allowed_actions.includes(action)) return;
  const payload = { request_id: crypto.randomUUID(), expected_revision: job.revision };
  if (action === "approve") payload.manifest_sha256 = job.manifest_sha256;
  if (action === "input") {
    const answer = decision === "provide" ? supplement(job) : refusal(job);
    if (!answer) return;
    Object.assign(payload, answer);
  }
  if (action === "review") Object.assign(payload, { decision, result_sha256: job.result_sha256 });
  return run(base + "/" + encodeURIComponent(active) + "/" + action, payload, active);
}
byId("create").onclick = () => create();
byId("target").onchange = controls;
byId("reconcile").onclick = () => change("reconcile");
byId("approve").onclick = () => change("approve");
byId("deny").onclick = () => change("input");
byId("provide").onclick = () => change("input", "provide");
byId("earlier").onclick = loadEarlier;
byId("cancel").onclick = () => change("cancel");
byId("refresh").onclick = () => readJob(active);
byId("retry").onclick = () => pending && run(pending.url, pending.body, pending.expectedId);
byId("review").onclick = () => create(jobs.get(active));
byId("accept").onclick = () => change("review", "accept_draft");
byId("reject").onclick = () => change("review", "reject");
async function start() {
  const health = await request("/api/v1/health");
  const auth = (health.data || health).auth;
  if (auth?.header !== "X-SAPD-Session-Token" || !auth.session_token) throw new Error("本机测试会话不可用");
  header = { [auth.header]: auth.session_token };
  sample = await request("/agent-lab/sample.json");
  if (sample.retained) {
    byId("retention").textContent = "本机合成演练。任务留在指定临时目录。重启后请从列表选择原任务，核对状态。";
  }
  byId("sample").textContent = "知识版本 " + sample.knowledge_version;
  sample.refs.forEach((ref, index) => {
    const label = line(byId("sources"), "label", "样例 " + (index + 1) + " · " + ref.canonical_ref);
    const input = document.createElement("input");
    input.type = "checkbox";
    input.id = "ref-" + index;
    input.onchange = controls;
    label.prepend(input);
  });
  await loadEarlier();
}
start().catch(error => notify("准备失败，请检查本机测试服务。" + error.message, true));
