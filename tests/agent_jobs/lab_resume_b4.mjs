// Offline DOM harness for the opt-in lab. No browser, remote server or user state.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const lab = new URL("../../scripts/agent_lab/", import.meta.url);
const html = readFileSync(new URL("index.html", lab), "utf8");
const script = readFileSync(new URL("lab.js", lab), "utf8");
const node = () => ({
  children: [], classList: { toggle() {} },
  append(el) { this.children.push(el); }, prepend(el) { this.children.unshift(el); },
  appendChild(el) { this.append(el); return el; }, replaceChildren() { this.children = []; },
  setAttribute(k, v) { this[k] = v; },
});
const elements = Object.fromEntries(Array.from(html.matchAll(/id="([\w-]+)"/g), ([, id]) => [id, node()]));
const document = { createElement: node, getElementById: key => elements[key],
  querySelectorAll: () => Object.values(elements) };
elements.target.value = "a2a-loopback";
const base = "/api/v1/agent-jobs";
const id = "a".repeat(32), old = "b".repeat(32);
const summary = { job_id: id, operation: "draft", revision: 7, state: "waiting_input",
  target_profile_id: "a2a-loopback" };
const binding = { attempt_id: "attempt", pending_id: "new", pending_digest: "digest" };
const selected = { ...summary, allowed_actions: ["input", "cancel"],
  preview: { instruction: "fixture", evidence: [{id: "E1", text: "sample"}] },
  sources: [{id: "E1", location: "A2"}], events: { items: [] },
  pending: { ...binding, kind: "evidence", options: [{ choice: "provide", input_id: "E1" }] } };
const requests = [];
let conflict, missing, drop;
async function fetch(url, options) {
  const body = options.body && JSON.parse(options.body);
  requests.push({url, body});
  const reply = data => ({ ok: true, json: async () => structuredClone(data) });
  if (url === "/api/v1/health") return reply({auth: {header: "X-SAPD-Session-Token", session_token: "local"}});
  assert.equal(options.headers["X-SAPD-Session-Token"], "local");
  if (url === "/agent-lab/sample.json") return reply({knowledge_version: "sample", refs: []});
  if (url === base + "/recent") return reply({data: {items: [summary], next_before: id}});
  if (url === base + "/recent?before=" + id) return reply({data: {items: [{...summary, job_id: old}]}});
  if (url === base + "/" + id + "?after_seq=0") {
    if (missing) throw new Error("Unavailable");
    return reply({data: selected});
  }
  if (conflict) {
    return {ok: false, status: 409, json: async () => ({ error: { code: "REVISION_CONFLICT" } })};
  }
  if (drop) throw new Error("No receipt");
  if (url === base + "/" + id + "/input") {
    return reply({data: {...selected, state: "pending_review", pending: null, allowed_actions: ["review"]}});
  }
  throw new Error("Unexpected path");
}
await runInNewContext(script, { document, fetch, crypto: {randomUUID: () => "fresh"}, clearTimeout });
assert.equal(elements.jobs.children.length, 1);
assert.equal(elements.jobs.children[0]["aria-current"], "false");
assert.equal(elements.current.children.length, 0);
assert.equal(requests.length, 3);
assert.ok(requests.every(r => !r.body));
await elements.jobs.children[0].onclick();
assert.equal(elements.provide.hidden, false);
assert.match(elements.provide.textContent, /E1/);
await elements.earlier.onclick();
assert.equal(elements.jobs.children.length, 2);
assert.equal(elements.jobs.children[0]["aria-current"], "true");
assert.equal(elements.earlier.hidden, true);
assert.equal(elements.provide.hidden, false);
selected.pending.options[0].input_id = "E9";
await elements.refresh.onclick();
assert.equal(elements.provide.hidden, true);
await elements.provide.onclick();
assert.ok(requests.every(r => !r.body));
selected.pending.options[0].input_id = "E1";
await elements.refresh.onclick();
await elements.provide.onclick();
assert.equal(requests.filter(r => r.body).length, 1);
assert.deepEqual(requests.at(-1), {url: base + "/" + id + "/input",
  body: { ...binding, choice: "provide", input_id: "E1", expected_revision: 7, request_id: "fresh" }});
assert.equal(elements.provide.hidden, true);
assert.equal(elements.review.hidden, false);
console.log("PASS recovered list, explicit selection, pagination, scoped input and review");
// A change in a second tab must invalidate the old action, including if the GET fails.
conflict = true;
const final = { state: "accepted_draft", revision: 9, pending: null, allowed_actions: [] };
const original = structuredClone(selected);
Object.assign(selected, final);
await elements.accept.onclick();
assert.deepEqual(requests.slice(-2).map(r => r.url), [base + "/" + id + "/review", base + "/" + id + "?after_seq=0"]);
assert.equal(elements.state.textContent, "已保留草稿");
assert.match(elements.notice.textContent, /REVISION_CONFLICT/);
assert.equal(elements.accept.hidden, true);
assert.equal(elements.retry.hidden, true);
Object.assign(selected, original);
await elements.refresh.onclick();
missing = true;
await elements.provide.onclick();
assert.equal(elements.provide.hidden, true);
assert.equal(elements.current.children.length, 0);
assert.equal(elements.jobs.children[0]["aria-current"], "false");
missing = conflict = false;
await elements.jobs.children[0].onclick();
drop = true;
await elements.provide.onclick();
assert.equal(elements.retry.hidden, false);
const lost = requests.at(-1);
drop = false;
Object.assign(selected, final);
await elements.retry.onclick();
assert.deepEqual(requests.at(-2), lost);
assert.equal(requests.at(-1).body, undefined);
assert.equal(elements.retry.hidden, true);
assert.equal(elements.state.textContent, "已保留草稿");
assert.equal(elements.accept.hidden, true);
console.log("PASS stale-tab conflict, failed refresh and repeated receipt recovery");
