(function () {
  const components = (window.sapdComponents = window.sapdComponents || {});
  const esc = value => components.utils.escapeHtml(String(value ?? ""));
  const arrows = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg>';
  const railIcon = '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><rect x="1.5" y="3" width="17" height="14" rx="2.5"/><path d="M8 3v14M4.3 7H5M4.3 10H5"/></svg>';
  const labels = ["能力分类", "能力域", "安全能力", "关注点"];
  const width = () => Number(window.innerWidth) || 1440;
  const normalize = value => String(value || "").trim().toLowerCase();
  const escapePattern = word => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const hue = n => ({ T: "#1075da", G: "#7555cc", M: "#008b71" })[n.root.code] || "#1075da";

  let root, actions, panel, requestedVisit, restored;
  let nodes = [], roots = [], open = new Set(), byId = new Map();
  let index = null, category = null, domain = null, density = "domain", rail = false, inspecting = false;
  let search = "", q = "", hit = 0, serial = 0;

  function name(n) {
    if (!n.code) return n.title;
    const code = escapePattern(n.code);
    return n.title.replace(new RegExp(`^${code}\\s+|\\s+${code}$`, "g"), "").trim() || n.title;
  }

  function visit(row, d = 0, p = null) {
    const n = {
      i: nodes.length, row, d, p, id: String(row.id || "").trim(),
      code: String(row.code || ""), title: String(row.title || ""),
      desc: row.focusDescription || row.description || "",
    };
    n.root = p?.root || n;
    nodes.push(n);
    if (n.id) byId.set(n.id, byId.has(n.id) ? null : n);
    n.kids = (row.domains || row.capabilities || row.focuses || []).map(child => visit(child, d + 1, n));
    n.hasHitBelow = n.kids.some(child => child.row.directMatch || child.hasHitBelow);
    return n;
  }

  // There is a single ledger and a single header in the original directory.
  // Row keys must refer to its complete order even in a filtered rendering.
  function assignOrdinals(groups) {
    const entries = new Map();
    let ordinal = 0;
    function walk(row, depth) {
      const id = String(row.id || "").trim();
      ordinal++;
      if (id) entries.set(id, entries.has(id) ? null : { ordinal, depth, code: String(row.code || "") });
      for (const child of row.domains || row.capabilities || row.focuses || []) walk(child, depth + 1);
    }
    for (const group of groups) walk(group, 0);
    for (const n of nodes) {
      const entry = entries.get(n.id);
      if (entry?.depth === n.d && entry.code === n.code) n.ordinal = entry.ordinal;
      else byId.delete(n.id);
    }
  }

  function annotationRows(rows) {
    const ordered = [];
    for (const row of rows) {
      if (row.dataset.r4Index == null) ordered.push(row);
      else if (row.dataset.directoryOrdinal) ordered[Number(row.dataset.directoryOrdinal)] = row;
    }
    return ordered;
  }

  function unique(n) {
    return Boolean(n?.id && byId.get(n.id) === n);
  }

  function visible(n) {
    if (category !== null && n.root.i !== category) return false;
    for (let p = n.p; p; p = p.p) if (!open.has(p.i)) return false;
    return true;
  }

  function expandPath(n) {
    for (let p = n.p; p; p = p.p) open.add(p.i);
  }

  function resetDepth(value) {
    density = value;
    open = new Set(nodes.filter(n => n.d < 3 && (q || value === "all" || n.d === 0 ||
      (value === "domain" && n.d === 1 && (domain === null ? n === n.root.kids[0] : domain === n.i))
    )).map(n => n.i));
  }

  function highlight(value, n) {
    const text = String(value || "");
    if (!q || !n.row.directMatch) return esc(text);
    const words = text.toLowerCase().includes(q) ? [q] : q.split(/\s+/);
    const pattern = new RegExp(words.map(escapePattern).join("|"), "ig");
    let pos = 0, html = "";
    for (const m of text.matchAll(pattern)) {
      html += esc(text.slice(pos, m.index)) + "<mark>" + esc(m[0]) + "</mark>";
      pos = m.index + m[0].length;
    }
    return html + esc(text.slice(pos));
  }

  function renderToolbar() {
    if (!roots.length) return "";
    const scopes = [null, ...roots].map(n => {
      const label = n ? esc(n.code + " " + name(n).replace(/^安全/, "").replace(/能力$/, "")) : "全部";
      return `<button type="button" data-scope="${n?.i ?? ""}" aria-pressed="${category === (n?.i ?? null)}">${label}</button>`;
    });
    return `<div class="r4-cap-commands">
      <button type="button" data-rail aria-label="切换能力目录" title="切换能力目录" aria-pressed="${rail}">${railIcon}</button>
      <div class="r4-segs">${scopes.join("")}</div>
      <div class="r4-depth"><select aria-label="展示层级"><option value="domain">按域浏览</option><option value="all">全部展开</option><option value="top">仅看 L0–L1</option></select></div>
    </div>`;
  }

  function railHtml() {
    return `<div class="r4-rail-head">能力结构<span>${nodes.filter(n => n.d === 1).length} 个能力域</span></div>${roots.map(r => `
      <section style="--tone:${hue(r)}">
        <button type="button" class="r4-parent" data-jump="${r.i}" aria-current="${category === r.i && domain === null}"><b>${esc(r.code)}</b>${esc(name(r))}</button>
        ${r.kids.map(n => `<button type="button" data-jump="${n.i}" aria-current="${domain === n.i}">
          <code>${esc(n.code)}</code><span>${esc(name(n).split(/\s+[A-Za-z]/)[0])}</span><small>${n.kids.length}</small>
        </button>`).join("")}
      </section>`).join("")}`;
  }

  function countLabel(n) {
    if (q) return !open.has(n.i) && n.hasHitBelow ? "含匹配项" : "";
    return n.d === 3 ? "" : n.kids.length + [" 个域", " 项能力", " 个关注点"][n.d];
  }

  function row(n) {
    const { d, i } = n;
    const expanded = open.has(i);
    const selected = i === index;
    const marker = unique(n)
      ? ` data-capability-directory-target-id="${esc(n.id)}" data-maintenance-id="${esc(n.id)}" data-directory-ordinal="${n.ordinal}"`
      : " data-directory-unresolved";
    const classes = d < 3 ? "standard-group-row capability-directory-group" : "maintenance-data-row standard-group-detail";
    const toggle = d === 3 ? "<i></i>" : `<button type="button" class="standard-group-toggle" data-fold="${i}" aria-expanded="${expanded}" aria-label="${expanded ? "收起" : "展开"}${esc(n.code)}">${arrows}</button>`;
    // Keep the old focus row label and first-cell copy value for saved Issue anchors.
    const codeValue = d === 3 ? ` data-copy-text="关注点 ${esc(n.code)}"` : "";
    return `<tr data-r4-index="${i}"${marker} data-annotation-row-label="${esc(n.code)}"
          class="${classes}${selected ? " active" : ""} depth-${d}${expanded ? " expanded" : ""}"
          data-standard-group="${esc(n.code)}" style="--tone:${hue(n)}" tabindex="0" aria-selected="${selected}"${visible(n) ? "" : " hidden"}>
        <td${codeValue}><div class="r4-coding">${toggle}<code>${highlight(n.code, n)}</code></div></td>
        <td><span class="r4-name">${d === 2 ? '<small class="hierarchy-level-label">L2</small>' : ""}${highlight(name(n), n)}</span></td>
        <td><div class="r4-desc" title="${esc(n.desc)}">${highlight(n.desc, n)}</div></td>
        <td><div class="r4-count"><span class="hierarchy-meta">${countLabel(n)}</span>${arrows}</div></td>
      </tr>`;
  }

  function aside() {
    const n = nodes[index];
    if (!inspecting || !n) return "";
    const ancestors = [];
    for (let p = n.p; p; p = p.p) ancestors.unshift(p);
    return `<div class="r4-info-label"><span>${labels[n.d]}</span><button type="button" aria-label="关闭详情" data-dismiss>×</button></div>
      <article style="--tone:${hue(n)}">
        <div class="r4-trail">${ancestors.map(a => `<button type="button" data-select="${a.i}">${esc(a.code)}</button> ${arrows} `).join("")}<b>${esc(n.code)}</b></div>
        <h2>${esc(name(n))}</h2><p>${esc(n.desc)}</p>
        ${n.kids.length ? `<h3>${labels[n.d + 1]}<small>${n.kids.length}${q ? " 项" : ""}</small></h3>
          ${n.kids.map(k => `<button type="button" data-select="${k.i}" class="r4-child"><code>${esc(k.code)}</code><span>${esc(name(k))}</span>${arrows}</button>`).join("")}` : ""}
      </article>
      ${unique(n) ? '<button type="button" data-map class="r4-map">在安全能力映射中查看　›</button>' : ""}`;
  }

  function prepareReturn(visit) {
    panel = requestedVisit = null;
    if (!visit?.selected || !Array.isArray(visit.expanded) || typeof visit.search !== "string") return;
    if (!/^knowledge:capability-directory:(?:gbt|gartner)?$/.test(visit.scope)) return;
    requestedVisit = visit;
    actions?.restore(visit.scope, visit.search);
  }

  function snapshot() {
    if (!panel || !root?.contains?.(panel)) return null;
    const scroll = panel.querySelector(".r4-scroll");
    return {
      selected: unique(nodes[index]) ? nodes[index].id : null, inspecting,
      expanded: [...open].map(i => nodes[i]).filter(unique).map(n => n.id),
      category: nodes[category]?.id, domain: nodes[domain]?.id, density, rail,
      search, scope: actions.scope(), hit, top: scroll.scrollTop, left: scroll.scrollLeft,
      tree: panel.querySelector("nav").scrollTop, aside: panel.querySelector("aside").scrollTop,
    };
  }

  function restoreDirectory(visit) {
    if (!visit || visit.search !== search) return;
    const selected = byId.get(visit.selected);
    if (visit.selected && !selected) return;
    const group = byId.get(visit.category);
    category = group?.d === 0 && (!selected || selected.root === group) ? group.i : null;
    const branch = byId.get(visit.domain);
    domain = branch?.d === 1 && branch.root.i === category ? branch.i : null;
    density = ["domain", "top", "all"].includes(visit.density) ? visit.density : "domain";
    rail = Boolean(visit.rail) && width() > 1150;
    open = new Set(visit.expanded.map(id => byId.get(id)).filter(n => n?.d < 3).map(n => n.i));
    index = selected?.i ?? null;
    inspecting = Boolean(selected && visit.inspecting);
    if (selected) expandPath(selected);
    restored = visit;
  }

  function render({ capabilityGroups = [], fullCapabilityGroups, selectedId, search: query = "", emptyState, revealSelection = false }) {
    const previous = snapshot();
    const saved = requestedVisit;
    requestedVisit = panel = restored = null;
    const selectionChanged = previous && (selectedId || null) !== (previous.selected || null) && (selectedId || nodes[index]?.d >= 2);
    nodes = [];
    byId = new Map();
    search = String(query).trim();
    q = normalize(search);
    roots = capabilityGroups.map(r => visit(r));
    assignOrdinals(fullCapabilityGroups || capabilityGroups);
    index = domain = category = null;
    inspecting = false;
    rail = width() > 1150;
    hit = 0;
    if (!roots.length) return `<div class="maintenance-empty-state">${esc(emptyState || "暂无安全能力清单。")}</div>`;
    resetDepth("domain");
    restoreDirectory(saved || (!selectionChanged && previous));
    const selected = byId.get(selectedId);
    if (!restored && selected) {
      index = selected.i;
      if (revealSelection) expandPath(selected);
    }
    return `<div class="r4-cap-list" data-version="${++serial}" data-rail-open="${rail}" data-inspect="${inspecting}">
      <nav class="r4-tree" aria-label="能力结构">${railHtml()}</nav>
      <div class="maintenance-table-scroll r4-scroll">
        <table class="r4-ledger capability-directory-maintenance-table hierarchical-directory-maintenance-table">
          <colgroup><col><col><col><col></colgroup>
          <thead><tr><th>编码与层级</th><th>能力 / 关注点名称</th><th>定义与说明</th><th>关联</th></tr></thead>
          <tbody>${nodes.map(row).join("")}</tbody>
        </table>
      </div>
      <aside class="r4-cap-aside" aria-label="能力详情"${inspecting ? "" : " hidden"}>${aside()}</aside>
    </div>`;
  }

  function syncControls() {
    panel.dataset.railOpen = String(rail);
    panel.dataset.inspect = String(inspecting);
    const controls = root.querySelector(".r4-cap-commands");
    controls.querySelector("[data-rail]").setAttribute("aria-pressed", String(rail));
    for (const b of controls.querySelectorAll("[data-scope]")) {
      b.setAttribute("aria-pressed", String((b.dataset.scope === "" ? null : Number(b.dataset.scope)) === category));
    }
    controls.querySelector("select").value = density;
    for (const button of panel.querySelectorAll("[data-jump]")) {
      button.setAttribute("aria-current", String(Number(button.dataset.jump) === (domain ?? category)));
    }
    const overlay = inspecting && width() < 1280;
    panel.querySelector("nav").inert = overlay;
    panel.querySelector(".r4-scroll").inert = overlay;
  }

  // Do not replace tbody: a saved field anchor can be the very node we are revealing.
  function updateRows() {
    for (const tr of panel.querySelectorAll("tr[data-r4-index]")) {
      const n = nodes[Number(tr.dataset.r4Index)];
      tr.hidden = !visible(n);
      tr.setAttribute("aria-selected", String(n.i === index));
      tr.classList.toggle("active", n.i === index);
      const expanded = open.has(n.i);
      if (tr.classList.contains("expanded") === expanded) continue;
      tr.classList.toggle("expanded", expanded);
      const button = tr.querySelector("[data-fold]");
      button.setAttribute("aria-expanded", String(expanded));
      button.setAttribute("aria-label", (expanded ? "收起" : "展开") + n.code);
      tr.querySelector(".hierarchy-meta").textContent = countLabel(n);
    }
  }

  function focusRow(i, center = false) {
    if (inspecting && width() < 1280) {
      panel.querySelector("[data-dismiss]")?.focus({ preventScroll: true });
      return;
    }
    const tr = panel.querySelector(`tr[data-r4-index="${i}"]`);
    if (!tr || tr.hidden) return;
    if (center) tr.scrollIntoView({ block: "center", inline: "nearest",
      behavior: window.matchMedia?.("(prefers-reduced-motion:reduce)")?.matches ? "instant" : "smooth" });
    tr.focus({ preventScroll: true });
  }

  function mount() {
    panel = root?.querySelector?.(".r4-cap-list");
    if (!panel) return;
    syncControls();
    const saved = restored;
    restored = null;
    if (!saved) return;
    if (inspecting) {
      actions.select(nodes[index].row);
      focusRow(index);
    }
    if (q) revealHit(search, saved.hit, false);
    const scroll = panel.querySelector(".r4-scroll");
    scroll.scrollTop = saved.top;
    scroll.scrollLeft = saved.left;
    panel.querySelector("nav").scrollTop = saved.tree;
    panel.querySelector("aside").scrollTop = saved.aside;
  }

  function revealHit(query, position = 0, reveal = true) {
    if (!q || normalize(query) !== q || !actions || (roots.length && !panel)) return false;
    const hits = nodes.filter(n => n.row.directMatch && (category === null || category === n.root.i));
    const count = hits.length;
    hit = count ? (((Number(position) || 0) % count) + count) % count : 0;
    const target = hits[hit];
    if (target && reveal) {
      if (inspecting && width() < 1280) select(null);
      if (!visible(target)) {
        expandPath(target);
        updateRows();
      }
    }
    const tr = target && panel.querySelector(`tr[data-r4-index="${target.i}"]`);
    actions.match(query, hit, count, tr, reveal);
    return true;
  }

  // Filtering changes table and row offsets. It never changes the object's
  // stable key, column, business label or value captured by a v2 Issue.
  function annotationAnchor(note, meta, { hashText, columnId, cellText }) {
    const ctx = note.context_json;
    if (note.context_invalid || !ctx?.row_id || meta.route !== "/knowledge/capabilities" ||
        meta.view !== "maintenance" || meta.context[2] !== "capability-directory") return null;
    const rows = Array.from(document.getElementById("sourceList")?.querySelectorAll("[data-maintenance-id]") || [])
      .filter(row => row.dataset.maintenanceId === ctx.row_id);
    if (rows.length !== 1) return null;
    const row = rows[0];
    const label = row.dataset.annotationRowLabel;
    if (row.dataset.capabilityDirectoryTargetId !== ctx.row_id || !label || hashText(label) !== meta.rowHash) return null;
    if (meta.objectType === "table_row") {
      if (ctx.column_id != null || meta.valueHash || !/^t\d+r\d+c0v0$/.test(meta.coordinate)) return null;
      return !note.object_title || note.object_title === label ? row : null;
    }
    const match = /^t\d+r\d+c([0-3])vcell$/.exec(meta.coordinate);
    if (meta.objectType !== "field_value" || !match || String(ctx.column_id) !== match[1]) return null;
    const cells = Array.from(row.cells).filter(cell => String(columnId(cell)) === match[1]);
    if (cells.length !== 1) return null;
    const value = cellText(cells[0]);
    if (!value || hashText(value) !== meta.valueHash || (note.object_title && note.object_title !== value)) return null;
    return cells[0];
  }

  function reveal(anchor) {
    const tr = anchor?.closest?.("tr[data-r4-index]");
    if (!tr || !panel?.contains(tr)) return false;
    const n = nodes[Number(tr.dataset.r4Index)];
    if (!unique(n) || n.id !== tr.dataset.maintenanceId) return false;
    if (category !== null && n.root.i !== category) category = domain = null;
    if (inspecting && width() < 1280) select(null);
    expandPath(n);
    syncControls();
    updateRows();
    return true;
  }

  function select(i, center = false) {
    const n = nodes[i];
    index = n?.i ?? null;
    inspecting = Boolean(n);
    if (n) expandPath(n);
    syncControls();
    updateRows();
    const side = panel.querySelector("aside");
    side.hidden = !inspecting;
    side.innerHTML = aside();
    side.scrollTop = 0;
    actions.select(unique(n) ? n.row : null);
    if (n) focusRow(i, center);
  }

  function dismiss() {
    const old = index;
    select(null);
    focusRow(old, width() < 1280);
  }

  function changeView(value, n = null) {
    if (width() <= 1150) rail = false;
    domain = n?.d === 1 ? n.i : null;
    category = n?.root.i ?? null;
    resetDepth(value);
    select(null);
    panel.querySelector(".r4-scroll").scrollTop = 0;
    if (domain !== null) focusRow(domain, true);
    if (q) revealHit(search, 0, false);
  }

  function act(data) {
    if ("rail" in data) {
      rail = !rail;
      syncControls();
    } else if ("map" in data) {
      const n = nodes[index];
      const r42Directory = snapshot();
      if (!inspecting || !unique(n) || !r42Directory) return;
      window.history.replaceState({ ...window.history.state, r42Directory }, "");
      actions.map({ route: "/capability-mapping", selectedCapabilityId: n.id, title: n.title, tab: "overview", fromDirectory: true });
    } else if ("dismiss" in data) {
      dismiss();
    } else if ("select" in data) {
      select(Number(data.select), true);
    } else if ("fold" in data) {
      const i = Number(data.fold);
      if (open.has(i)) open.delete(i);
      else open.add(i);
      if (nodes[index] && !visible(nodes[index])) select(null);
      else updateRows();
      if (q) revealHit(search, hit, false);
      panel.querySelector(`[data-fold="${i}"]`)?.focus({ preventScroll: true });
    } else if ("jump" in data || "scope" in data) {
      const s = data.jump ?? data.scope;
      changeView("domain", s === "" ? null : nodes[Number(s)]);
    } else if ("r4Index" in data) {
      select(Number(data.r4Index));
    }
  }

  function guarded(action) {
    const current = panel;
    actions.guard(() => {
      if (panel === current && root.contains(current)) action();
    }, "安全能力清单");
  }

  function bind(container, handlers) {
    if (!container?.addEventListener || container === root) return;
    root = container;
    actions = handlers;
    root.addEventListener("click", event => {
      const trigger = event.target.closest(".r4-cap-commands button,.r4-cap-list button,.r4-cap-list tr[data-r4-index]");
      if (event.defaultPrevented || !panel || !trigger) return;
      event.stopImmediatePropagation();
      guarded(() => act(trigger.dataset));
    }, true);
    root.addEventListener("change", event => {
      if (!panel || !event.target.matches(".r4-depth select")) return;
      const value = event.target.value;
      event.target.value = density;
      guarded(() => changeView(value, roots.find(r => r.i === category)));
    });
    root.addEventListener("keydown", event => {
      if (!panel || event.defaultPrevented || event.isComposing) return;
      const target = event.target;
      if (event.key === "Escape" && (inspecting || (rail && width() <= 1150))) {
        event.preventDefault();
        event.stopPropagation();
        guarded(() => {
          if (inspecting) return dismiss();
          rail = false;
          syncControls();
          root.querySelector(".r4-cap-commands [data-rail]").focus();
        });
      } else if (event.key === "Enter" && q && target.id === "sourceSearchInput" &&
                 nodes.filter(n => n.row.directMatch && (category === null || n.root.i === category)).length === 1) {
        event.preventDefault();
        event.stopPropagation();
        guarded(() => revealHit(search));
      } else if (["Enter", " "].includes(event.key) && target.matches(".r4-cap-list tr[data-r4-index]")) {
        event.preventDefault();
        target.click();
      }
    }, true);
    window.matchMedia?.("(max-width:1150px)")?.addEventListener?.("change", event => {
      rail = !event.matches;
      if (panel) syncControls();
    });
    window.matchMedia?.("(max-width:1279px)")?.addEventListener?.("change", event => {
      if (!panel) return;
      const entering = event.matches && inspecting && panel.querySelector(".r4-scroll").contains(document.activeElement);
      syncControls();
      if (entering) focusRow(index);
    });
  }

  components.CapabilityDirectoryMaintenanceTable = { render, renderToolbar, bind, mount, prepareReturn, revealHit, reveal, annotationAnchor, annotationRows };
})();
