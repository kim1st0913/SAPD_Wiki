// R4.2 directory controls. Keep the original rows, branch IDs and annotation targets.
(() => {
  "use strict";
  const components = window.sapdComponents = window.sapdComponents || {};
  const instances = new WeakMap();
  const saved = new Map();
  const selector = [
    ".environment-object-directory-table.is-master",
    ".technology-module-maintenance-table",
    ".technical-measure-maintenance-table",
    ".work-function-maintenance-table",
  ].join(",");

  const all = (node, selector) => Array.from(node.querySelectorAll(selector));
  const text = node => (node?.textContent || "").replace(/\s+/g, " ").trim();
  function el(tag, cls, content) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (content != null) n.textContent = content;
    return n;
  }
  function button(cls, title, callback) {
    const b = el("button", cls, title);
    b.type = "button";
    b.addEventListener("click", e => { e.stopPropagation(); callback(b); });
    return b;
  }
  function nameOf(row) {
    const title = row.querySelector(".standard-group-main strong")?.cloneNode(true);
    title?.querySelector(".type-pill")?.remove();
    return text(title);
  }
  function clipList(cell, keep = 1) {
    const chips = all(cell, ".relation-chip");
    if (chips.length <= keep) return;
    const rest = chips.slice(keep);
    const label = "+" + rest.length;
    const more = button("r4g-more", label, () => update(more.getAttribute("aria-expanded") !== "true"));
    function update(open) {
      rest.forEach(chip => chip.classList.toggle("r4g-more-hidden", !open));
      more.textContent = open ? "收起" : label;
      more.setAttribute("aria-expanded", String(open));
      more.setAttribute("aria-label", open ? "收起其余关联" : "展开其余 " + rest.length + " 项关联");
      cell.classList.toggle("r4g-list-open", open);
    }
    chips.at(-1).after(more);
    update(false);
  }

  function prepare(root, table, model, changeGroup) {
    if (instances.has(table)) return;
    const body = table.closest(".source-local-search-body");
    const lead = root.querySelector(".source-local-toolbar-leading");
    const scroll = table.closest(".maintenance-table-scroll");
    if (!body || !lead || !scroll || !table.tBodies[0]) return;
    const env = table.classList.contains("environment-object-directory-table");
    const fn = table.classList.contains("work-function-maintenance-table");
    const measure = table.classList.contains("technical-measure-maintenance-table");
    const kind = env ? "env" : fn ? "functions" : measure ? "measures" : "modules";
    const query = (root.querySelector("#sourceSearchInput")?.value || "").trim();
    const catalogue = saved.get(kind) || { tab: "", group: "", top: 0, rail: 0 };
    saved.set(kind, catalogue);
    // A redraw during the same search preserves its group without altering the full catalogue.
    if (!query) catalogue.filtered = null;
    else if (catalogue.filtered?.query !== query) {
      catalogue.filtered = { query, tab: "tree", group: "", top: 0, rail: 0 };
    }
    const state = query ? catalogue.filtered : catalogue;
    const rows = all(table, "tbody tr[data-maintenance-id]");
    if (!rows.length) return;
    // Unmatched or ambiguous rows do not acquire metadata from a neighbouring record.
    const byId = new Map();
    for (const item of model.rows || []) {
      const id = String(item.id || "");
      if (id) byId.set(id, byId.has(id) ? null : item);
    }
    const selected = rows.filter(row => model.selectedId
      ? row.dataset.maintenanceId === String(model.selectedId)
      : row.classList.contains("active"));
    const active = selected.length === 1 ? selected[0] : null;
    const headers = table.tHead.rows[0];
    const tools = el("div","r4g-tools");
    lead.append(tools);
    body.classList.add("r4g-body");
    table.classList.add("r4g-table","r4g-" + kind);
    const rail = el("nav","r4g-spine");
    const select = el("select","r4g-select");
    const heading = env ? "环境与子类" : fn ? "职能层级" : measure ? "关联作用域" : "安全领域";
    rail.setAttribute("aria-label", heading);
    select.setAttribute("aria-label", heading);
    scroll.before(rail);
    body.querySelectorAll(".maintenance-table-endcap,.capability-directory-toolbar").forEach(n => n.remove());
    const groupRows = all(table,"tr[data-standard-group]");
    const names = new Map(groupRows.map(row => [row.dataset.standardGroup,nameOf(row)]));
    const groups = new Map(), byRow = new Map(), tabs = [], contexts = new Map();
    function group(key, label, parent = "") {
      if (!groups.has(key)) groups.set(key, { key, label, parent, rows:new Set() });
      return groups.get(key);
    }
    function add(key,label,row,parent="") {
      group(key,label,parent).rows.add(row);
    }
    function columns(labels) {
      Array.from(headers.cells).forEach((th,i) => {
        if (labels[i]) th.textContent = labels[i];
      });
    }
    if (env) {
      table.querySelector("colgroup")?.remove();
      columns(["编码","名称","定义","关联使用"]);
      for (const tr of groupRows) {
        const key = tr.dataset.standardGroup;
        const members = rows.filter(row => row.dataset.standardParent === key);
        if (members.length) tabs.push({key,label:names.get(key),members});
      }
      // Never join environment objects on the displayed path or on a shared name.
      // The context reference, exact parent and all route parameters travel together.
      for (const tr of all(table, ".environment-master-context-row")) {
        const id = tr.dataset.masterContextParent;
        const route = tr.querySelector("[data-context-ref]")?.dataset;
        if (!route) continue;
        const envId = route.environmentId;
        const segmentId = route.environmentSegmentId;
        const candidates = (byId.get(id)?.contexts || []).filter(context =>
          context.contextRef === route.contextRef
          && (context.routeParams?.environment_id || "") === envId
          && (context.routeParams?.segment_id || "") === segmentId
          && (context.routeParams?.object_id || "") === route.environmentObjectId);
        const parts = candidates.length === 1 ? candidates[0].contextPath : [];
        const path = {
          tr, parts: parts || [], env: envId && "e:" + envId,
          segment: envId && segmentId && JSON.stringify([envId, segmentId]),
        };
        if (!contexts.has(id)) contexts.set(id, []);
        contexts.get(id).push(path);
      }
      for (const row of rows) byRow.set(row,contexts.get(row.dataset.maintenanceId) || []);
      const tabBar = el("div","r4g-segments");
      tabBar.setAttribute("role","group");
      tabBar.setAttribute("aria-label","按对象类型查看");
      tools.append(tabBar);
      for (const item of [...tabs,{key:"tree",label:"层级联查"}]) {
        const b = button("r4g-tab", item.label, () => choose("", item));
        b.dataset.r4gTab = item.key;
        if (item.members) b.append(el("span","r4g-number",item.members.length));
        tabBar.append(b);
      }
      for (const row of rows) {
        const toggle = row.querySelector("[data-environment-master-record-toggle]");
        if (!toggle) continue;
        toggle.addEventListener("click", event => {
          event.stopPropagation();
          toggle.setAttribute("aria-expanded", String(toggle.getAttribute("aria-expanded") !== "true"));
          showPaths(row);
        });
      }
    } else if (measure) {
      // Hide the sequence field visually. Keep the remaining field coordinates stable.
      if (text(headers.cells[0]) === "序号") {
        headers.deleteCell(0);
        rows.forEach(row => {
          const trigger = row.cells[0].querySelector("[data-maintenance-detail]");
          if (trigger) row.cells[1].append(trigger);
          Array.from(row.cells).forEach((cell, i) => { cell.dataset.annotationColumn = String(i); });
          row.deleteCell(0);
        });
      }
      columns(["安全技术措施","关联技术服务","作用域","关联环境"]);
      for (const row of rows) {
        const measureRow = byId.get(row.dataset.maintenanceId);
        for (const scope of measureRow?.applicableScopes || []) {
          const id = scope.id || scope.code;
          const label = scope.title || scope.name || scope.code;
          if (id && label) add("scope:" + id, label, row);
        }
        Array.from(row.cells).slice(1).forEach(cell => clipList(cell));
      }
    } else {
      if (fn) {
        headers.deleteCell(2);
        headers.cells[1].colSpan = 2;
        columns(["编码","职能名称与简述","GB/T 42446 映射","Gartner 映射","关联流程"]);
      } else {
        headers.prepend(el("th","","安全系统"));
        columns(["安全系统","模块名称与定义","关联技术服务","关联环境"]);
      }
      for (const row of rows) {
        const [layer,child] = row.dataset.standardLineage.split(/\s+/);
        add(layer,names.get(layer),row);
        if (fn) {
          add(child,names.get(child),row,layer);
          // Retain both original cells: the two lines share one visual column,
          // while old field Issues still address columns one and two separately.
          const title = row.cells[1], desc = row.cells[2];
          title.classList.add("r4g-title");
          const strong = el("strong");
          strong.append(...title.childNodes);
          title.append(strong);
          const note = desc.querySelector("span");
          if (note) {
            note.classList.add("r4g-desc");
            note.title = text(desc);
          }
          for (const chip of all(row,".standard-tooltip-chip")) {
            chip.classList.add("r4g-map");
            if (text(chip)==="0") chip.classList.add("is-zero");
          }
        } else {
          Array.from(row.cells).forEach((cell, i) => { cell.dataset.annotationColumn = String(i); });
          const system = el("td","r4g-system",names.get(child));
          system.dataset.annotationColumn = String(row.cells.length);
          row.prepend(system);
          const note = row.querySelector(".module-title-cell > span");
          if (note) { note.title = text(note); note.classList.add("r4g-desc"); }
          clipList(row.cells[2]); clipList(row.cells[3]);
        }
      }
    }
    groupRows.forEach(tr => { tr.hidden = true; tr.classList.add("r4g-original"); });
    if (!fn && !env) {
      for (const tab of all(lead,"[data-source-page]")) {
        const page = tab.dataset.sourcePage;
        const source = (model.sectionTabs || []).find(item => (item.sourcePage || item.id) === page);
        const count = String(source?.count ?? "");
        if (/^\d+$/.test(count) && !tab.querySelector(".r4g-number")) tab.append(el("span","r4g-number",count));
      }
    }
    tools.append(select);
    let members = rows, current = "";
    function relates(path) { return !current || path.env === current || path.segment === current; }
    function showPaths(row) {
      const paths = byRow.get(row) || [];
      const toggle = row.querySelector("[data-environment-master-record-toggle]");
      const open = toggle?.getAttribute("aria-expanded") === "true";
      const total = paths.filter(relates).length;
      for (const p of paths) p.tr.hidden = row.hidden || !open || !relates(p);
      if (toggle) {
        toggle.textContent = open ? "收起关联" : "展开关联 · " + total;
        toggle.disabled = !total;
      }
    }
    function choose(key, tab = null, fromSelect = false) {
      const excludes = tab ? tab.members && !tab.members.includes(active)
        : key && !groups.get(key)?.rows.has(active);
      if (active && excludes) {
        // A native select changes before the guard can show. Roll it back until confirmed.
        if (fromSelect) select.value = current;
        changeGroup?.(() => {
          if (tab) {
            state.tab = tab.key;
            state.rail = 0;
          }
          state.group = key;
          state.top = 0;
          // The owner clears the selected object and synchronously renders a fresh table.
          window.requestAnimationFrame(() => {
            if (!root.querySelector("table.r4g-" + kind) || saved.get(kind) !== catalogue) return;
            if ((catalogue.filtered || catalogue) !== state) return;
            const segment = tab && all(root, "[data-r4g-tab]").find(b => b.dataset.r4gTab === tab.key);
            const group = all(root, "[data-r4g-key]").find(b => b.dataset.r4gKey === key);
            const picker = root.querySelector(".r4g-select");
            // Closing the inspector can replace the narrow picker with the full rail.
            const preferred = fromSelect ? picker : group;
            const alternate = fromSelect ? group : picker;
            const control = tab ? segment : preferred?.getClientRects?.().length === 0 ? alternate : preferred;
            control?.focus({ preventScroll: true });
          });
        });
        return;
      }
      if (!tab) return apply(key, true);
      state.tab = tab.key;
      state.group = "";
      state.top = state.rail = 0;
      build(false);
    }
    function apply(key, reset) {
      current = groups.has(key) ? key : "";
      state.group = current;
      select.value = current;
      for (const b of all(rail,"[data-r4g-key]")) b.setAttribute("aria-pressed",String(b.dataset.r4gKey===current));
      const visible = groups.get(current)?.rows || new Set(members);
      for (const row of rows) {
        row.hidden = !visible.has(row);
        if (env) showPaths(row);
      }
      if (reset) state.top = scroll.scrollTop = 0;
    }
    function build(initial) {
      if (env) {
        const selected = tabs.find(t => t.members.includes(active));
        const desired = state.tab || tabs[0]?.key;
        const mode = initial && selected && desired !== "tree" ? selected.key : desired;
        const tab = tabs.find(t => t.key===mode);
        members = tab ? tab.members : rows;
        state.tab = mode;
        for (const b of all(tools,"[data-r4g-tab]")) b.setAttribute("aria-pressed",String(b.dataset.r4gTab===mode));
        groups.clear();
        if (!tab || !tab.key.endsWith(":information_environment")) {
          for (const row of members) for (const p of byRow.get(row)) {
            if (p.env && p.parts[0]) add(p.env,p.parts[0],row);
            if (p.segment && p.parts[1]) add(p.segment,p.parts[1],row,p.env);
          }
        }
        for (const row of rows) {
          const name = row.cells[1];
          name.querySelector(".r4g-kind")?.remove();
          if (!tab) {
            const marker = el("small","r4g-kind");
            marker.dataset.label = names.get(row.dataset.standardParent);
            name.prepend(marker);
          }
        }
      }
      rail.replaceChildren(el("div","r4g-heading",heading));
      select.replaceChildren();
      const hasRail = groups.size>0;
      body.classList.toggle("r4g-split",hasRail);
      tools.classList.toggle("r4g-responsive",hasRail);
      function item(key,label,count,child=false) {
        const b = button("r4g-item" + (child?" is-child":""),"",() => choose(key));
        b.dataset.r4gKey = key;
        b.append(el("span","r4g-label",label),el("span","r4g-number",count));
        rail.append(b);
        const option = el("option","",(child?"　":"")+label+" · "+count);
        option.value = key;
        select.append(option);
      }
      item("","全部",members.length);
      for (const g of groups.values()) {
        if (g.parent) continue;
        item(g.key,g.label,g.rows.size);
        for (const sub of groups.values()) if (sub.parent===g.key) item(sub.key,sub.label,sub.rows.size,true);
      }
      const first = groups.keys().next().value;
      let key = state.group;
      if (!env && !measure && !query && !state.initialized) key = first;
      if (initial && active && key && !groups.get(key)?.rows.has(active)) {
        key = [...groups.values()].find(g => g.rows.has(active))?.key || "";
        state.top = 0;
      }
      if (!query) state.initialized = true;
      apply(key,false);
      scroll.scrollTop = state.top;
      rail.scrollTop = state.rail;
    }
    select.addEventListener("change", () => choose(select.value, null, true));
    scroll.addEventListener("scroll",() => {if (table.isConnected) state.top = scroll.scrollTop;},{passive:true});
    rail.addEventListener("scroll",() => {if (table.isConnected) state.rail = rail.scrollTop;},{passive:true});
    build(true);

    // Search, favourites and Issue return can target a different group or a folded value.
    // Do not let the retired table expander open unrelated branches.
    instances.set(table, anchor => {
      const tr = anchor.closest("tr");
      const context = tr?.dataset.masterContextParent;
      const row = context ? rows.find(r => r.dataset.maintenanceId === context) : tr;
      if (!row || !rows.includes(row)) return false;
      if (env && !members.includes(row)) {
        state.tab = row.dataset.standardParent;
        state.group = "";
        build(false);
      }
      if (row.hidden || (context && !(byRow.get(row) || []).some(p => p.tr === tr && relates(p)))) {
        const exact = [...groups.values()].find(group => group.rows.has(row));
        apply(env || measure ? "" : exact?.key || "", false);
      }
      if (context) {
        row.querySelector("[data-environment-master-record-toggle]")?.setAttribute("aria-expanded","true");
        showPaths(row);
      }
      const folded = anchor.closest(".r4g-more-hidden");
      if (folded) folded.closest("td")?.querySelector(".r4g-more[aria-expanded=false]")?.click();
      return true;
    });
  }

  function refresh(viewModel = {}, { changeGroup } = {}) {
    const root = document.getElementById("sourceList");
    if (!root) return;
    all(root, selector).forEach(table => prepare(root, table, viewModel, changeGroup));
  }

  function reveal(anchor) {
    const table = anchor?.closest?.("table.r4g-table");
    return Boolean(table && instances.get(table)?.(anchor));
  }

  components.DirectoryGroups = { refresh, reveal };
})();
