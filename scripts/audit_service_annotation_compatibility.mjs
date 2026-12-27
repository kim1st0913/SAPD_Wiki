// Run with --baseline to also reproduce the saved keys using the actual 8993986
// renderer and app. The default audit works without a Git checkout or data files.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const route = "/knowledge/technical-services";
const file = (name) => "frontend/capability-browser/" + name;
const current = (name) => readFileSync(file(name), "utf8");
const original = (name) => execFileSync("git", ["show", "8993986:" + file(name)], { encoding: "utf8" });
const noop = () => {};
const row = {
  id: "service-77", code: "S-77", index: 1, title: "冗余保护", serviceLabel: "S-77 冗余保护",
  ownershipFocuses: ["应用安全 / 应用冗余"],
  linkedModuleMeasures: [{ kind: "安全技术模块", code: "M-1", title: "运行防护" }],
  linkedSystems: ["系统 A", "关联系统", "系统 C"],
  environmentObjectPairs: ["环境 A", "关联环境"],
};

// Only the actual renderer supplies row identities, copy values, ordering and
// logical columns. This small DOM adapter models selectors used by v2 anchors.
function tableDom(html) {
  const root = node("main", {}, null);
  let active = root;
  for (const [token, tag, attrs] of html.matchAll(/<\/?([a-z0-9]+)([^>]*)>|[^<]+/gi)) {
    if (!tag) active.textContent += token;
    else if (token.startsWith("</")) {
      assert.equal(active.tag, tag);
      active.parent.textContent += active.textContent;
      active = active.parent;
    } else {
      const fields = Object.fromEntries([...attrs.matchAll(/\s+([\w-]+)(?:="([^"]*)")?/g)].map(([, k, v]) => [k, v ?? ""]));
      const child = node(tag, fields, active);
      active.children.push(child);
      active = child;
    }
  }
  assert.equal(active, root);
  return root;

  function node(tag, fields, parent) {
    const dataset = Object.fromEntries(Object.entries(fields).filter(([k]) => k.startsWith("data-"))
      .map(([k, v]) => [k.slice(5).replace(/-(.)/g, (_, c) => c.toUpperCase()), v]));
    return {
      tag, parent, dataset, children: [], textContent: "", hidden: "hidden" in fields,
      isConnected: true, classList: { add: noop }, setAttribute: noop,
      get cells() { return this.children; },
      get cellIndex() { return parent.children.indexOf(this); },
      getBoundingClientRect() {
        for (let el = this; el; el = el.parent) if (el.hidden) return { width: 0, height: 0 };
        return { width: 1, height: 1 };
      },
      matches(selector) {
        return selector.split(/,\s*/).some((part) => {
          if (part === tag) return true;
          const match = /^([\w.-]+)?(?:\[([\w-]+)(?:="([^"]*)")?\])?$/.exec(part);
          if (!match || (!match[2] && !match[1]?.startsWith("."))) return false;
          return (!match[1] || fields.class?.split(" ").includes(match[1].slice(1)))
            && (!match[2] || (match[2] in fields && (!match[3] || fields[match[2]] === match[3])));
        });
      },
      closest(s) { return this.matches(s) ? this : parent?.closest(s) || null; },
      querySelector(s) { return this.querySelectorAll(s)[0] || null; },
      querySelectorAll(s) {
        return this.children.flatMap((child) => [...(child.matches(s) ? [child] : []), ...child.querySelectorAll(s)]);
      },
    };
  }
}

function render(read = current, rows = [row]) {
  const window = { addEventListener: noop, requestAnimationFrame: noop, getComputedStyle: () => ({}) };
  const document = { addEventListener: noop };
  const ctx = vm.createContext({ window, document, URLSearchParams, console });
  for (const name of ["displayLabels.js", "components/AppShell.js", "components/TechnicalServiceMaintenanceTable.js", "app.js"]) {
    const js = read(name).replace(/\ninit\(\);\s*$/, "");
    assert.ok(!js.endsWith("\ninit();"));
    vm.runInContext(js, ctx, { filename: name });
  }
  Object.assign(vm.runInContext("state", ctx), {
    activeRoute: route, activeView: "maintenance", activeMaintenancePage: "services",
    activeStandardFramework: "crf", activeReferenceTab: "gbt", activeStandardTableId: "controls",
  });
  const html = window.sapdComponents.TechnicalServiceMaintenanceTable.render({ rows, search: "冗余" });
  const root = tableDom(html);
  Object.assign(document, {
    getElementById: (id) => id === "sourceList" ? root : null,
    querySelectorAll: (s) => root.querySelectorAll(s), querySelector: (s) => root.querySelector(s),
  });
  ctx.scheduleAnnotationAnchorMarkers = noop;
  return { ctx, root };
}

function renderedNotes(read) {
  const { ctx, root } = render(read);
  const service = root.querySelector("[data-maintenance-id]");
  const values = service.querySelectorAll("[data-annotation-value]");
  return [service, ...values].map((element) => {
    const target = ctx.annotationTargetFromElement(element);
    const context = ctx.buildUserNoteContext(target, null, element);
    return [target.title, target.targetRef.split(":").slice(9).join(":"), context.row_id, context.column_id || ""];
  });
}

// Saved output of renderedNotes(original) in the previous service table.
const previous = [
  ["S-77 冗余保护", "1r8a8c:t0r2c0v0", "service-77", ""],
  ["S-77 冗余保护", "1r8a8c:t0r2c1v0:1r8a8c", "service-77", "1"],
  ["应用安全 / 应用冗余", "1r8a8c:t0r2c2v0:1uepqud", "service-77", "2"],
  ["安全技术模块 | M-1 运行防护", "1r8a8c:t0r2c3v0:110not6", "service-77", "3"],
  ["系统 A", "1r8a8c:t0r2c4v0:110rs80", "service-77", "4"],
  ["关联系统", "1r8a8c:t0r2c4v1:169f5ja", "service-77", "4"],
  ["系统 C", "1r8a8c:t0r2c4v2:110rs82", "service-77", "4"],
  ["环境 A", "1r8a8c:t0r2c5v0:11epwa0", "service-77", "5"],
  ["关联环境", "1r8a8c:t0r2c5v1:169gjwu", "service-77", "5"],
];
const notes = previous.map(([object_title, suffix, row_id, column_id], index) => {
  const object_type = index ? "field_value" : "table_row";
  const target_ref = `base:${object_type}:v2:%2Fknowledge%2Ftechnical-services:maintenance:services:gbt:crf:controls:${suffix}`;
  return { target_ref, object_title, object_type, page_route: route, anchor_type: index ? "field" : "row",
    context_json: { v: 1, row_id, ...(column_id ? { column_id } : {}) } };
});

if (process.argv.includes("--baseline")) test("8993986 renders the original persisted service keys", () => {
  assert.deepEqual(renderedNotes(original), previous);
});

test("new service rendering preserves logical v2 row, name, ownership and relation keys", () => {
  assert.deepEqual(renderedNotes(current), previous);
  const { ctx } = render();
  for (const note of notes) {
    const anchor = ctx.findAnnotationAnchorElement(note, { includeHidden: true });
    assert.ok(anchor, note.object_title);
    assert.equal(ctx.noteMatchesBranch(note, anchor), true);
    assert.equal(ctx.findAnnotationAnchorElement({ ...note, context_json: undefined }, { includeHidden: true }), anchor);
  }
});

test("restoring a folded relation reveals only the exact value, opens its group and updates +N", () => {
  const { ctx, root } = render();
  const service = root.querySelector("[data-maintenance-id]");
  const more = service.querySelector(".r3-more");
  const note = notes.find((item) => item.object_title === "关联系统");
  service.hidden = true;
  assert.equal(ctx.findAnnotationAnchorElement(note), null);
  const anchor = ctx.resolveAnnotationAnchorElement(note);
  assert.equal(service.hidden, false);
  assert.equal(anchor.hidden, false);
  assert.equal(anchor.dataset.copyText, note.object_title);
  assert.equal(more.textContent, "+1");
  assert.equal(service.querySelectorAll("[data-annotation-collapsed]").filter((node) => node.hidden).length, 2);
});

test("missing identities, cross-column values, old serial cells and ambiguous copies cannot jump", () => {
  const note = notes.find((item) => item.object_title === "关联系统");
  const { ctx } = render();
  for (const invalid of [
    { context_json: { ...note.context_json, row_id: "other" } },
    { context_json: { ...note.context_json, column_id: "5" } },
    { context_json: { v: 1, column_id: "4" } },
    { object_title: "系统 A" }, { context_invalid: true },
    { target_ref: note.target_ref.replace("c4v1", "c0vcell") },
    { page_route: "/knowledge/scopes" },
  ]) assert.equal(ctx.resolveAnnotationAnchorElement({ ...note, ...invalid }), null);
  const find = (rows, entry = note) => render(current, rows).ctx.resolveAnnotationAnchorElement(entry);
  assert.equal(find([{ ...row, id: "different" }]), null);
  assert.equal(find([row, row]), null);
  assert.equal(find([row, { ...row, id: "other" }], { ...note, context_json: undefined }), null);
  assert.equal(find([{ ...row, linkedSystems: ["系统 A", "关联系统", "关联系统"] }]), null);
  assert.equal(find([{ ...row, linkedSystems: ["系统 A", "已变更"], environmentObjectPairs: ["环境 A", "关联系统"] }]), null);
  assert.equal(find([{ ...row, linkedSystems: ["系统 C", "系统 A", "关联系统"] }]).dataset.copyText, "关联系统");
});
