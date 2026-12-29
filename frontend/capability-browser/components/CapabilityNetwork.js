/* R5.2 interactive capability map. The layout and the SVG keep only the current
   projection. The host owns replacement of the detail pane and service navigation. */
(() => {
  "use strict";
  const components = (window.sapdComponents = window.sapdComponents || {});
  const Layout = components.CapabilityNetworkLayout;
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[x]);
  const $ = (s, e) => e.querySelector(s),
    all = (s, e) => [...e.querySelectorAll(s)],
    arr = (v) => (Array.isArray(v) ? v : []);
  const shades = {
    root: "#0873ea",
    domain: "#1680ca",
    capability: "#337ed4",
    focus: "#7763d3",
    module: "#398ab8",
    measure: "#bb763d",
    service: "#2b93bd",
    duty: "#198f79",
    work: "#6570c6",
    process: "#6570c6",
    standard: "#c48325",
    control: "#c48325",
    scope: "#2089db",
  };
  const names = {
    domain: "能力域",
    capability: "安全能力",
    focus: "关注点",
    service: "技术服务",
    module: "技术模块",
    measure: "技术措施",
    duty: "安全职能",
    work: "安全工作",
    process: "管理流程",
    standard: "标准与框架",
    control: "控制项",
    scope: "作用域",
  };
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
  const palette = (code, fallback) => {
    // Values are restricted to the existing scope palette by serviceScopeCode.
    const scope = window.sapdDisplay?.serviceScopeCode?.(code);
    return scope ? "var(--sapd-scope-" + scope.slice(2).toLowerCase() + ")" : fallback;
  };
  const title = (o) => o?.title || o?.name || o?.label || o?.code;
  const unavailable = new Set([
    "ambiguous",
    "ambiguous_service_mapping",
    "pending",
    "missing",
    "no_service",
    "not_applicable",
  ]);
  const placeholder = /^(?:待补充|暂无|待确认|未编号|n\/?a|null|none|\/|[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})$/i;
  function displayValue(value) {
    const text = String(value ?? "").trim();
    return placeholder.test(text) ? "" : text;
  }
  function network({ map, focusOverview, technicalRows }) {
    const source = map?.focus,
      selected = focusOverview?.selected;
    if (!source?.id || !selected?.id || source.id !== selected.id || source.type !== selected.type) return null;
    const point = source.type === "capability_focus",
      cap = source.type === "capability",
      nodes = new Map(),
      edges = new Map();
    function make(kind, id, text, code = "", extra = {}) {
      const label = displayValue(text);
      if (!id || !label) return;
      const key = kind + ":" + id;
      if (!nodes.has(key))
        nodes.set(key, {
          key,
          id,
          kind,
          label,
          code: displayValue(code),
          color: shades[kind],
          neighbors: new Set(),
          ...extra,
        });
      return nodes.get(key);
    }
    function link(a, b, rel, via = false) {
      if (!a || !b || a === b) return;
      const key = JSON.stringify([a.key, b.key, rel]);
      if (!edges.has(key)) {
        edges.set(key, { a, b, rel, via });
        a.neighbors.add(b);
        b.neighbors.add(a);
      }
    }
    const category = {
      capability_category: "能力分类",
      capability_domain: "能力域",
      capability: "安全能力",
      capability_focus: "关注点",
    }[source.type];
    if (!category) return null;
    const root = make("root", source.id, title(source), source.code, { category });
    if (!root) return null;
    if (!cap && !point) {
      // L0 and L1 share the ViewModel's real paths. Never derive a parent from
      // a code prefix, or use a child's identity as the selected root.
      const top = source.type === "capability_category";
      for (const { focus, path } of arr(focusOverview.rows)) {
        const { category, domain, capability } = path || {};
        if ((top ? category : domain)?.id !== root.id || !capability?.id) continue;
        const parent = top ? make("domain", domain?.id, title(domain), domain?.code) : root;
        if (!parent) continue;
        if (top) link(root, parent, "包含");
        const child = make("capability", capability.id, title(capability), capability.code);
        link(parent, child, "包含");
        if (child && !top && focus?.id === path.focus?.id)
          link(child, make("focus", focus.id, title(focus), focus.code), "包含");
      }
    } else {
      const tech = map.technical || {},
        mg = map.management || {},
        std = map.standards || {};
      const navigation = new Set();
      if (point)
        for (const row of arr(technicalRows)) {
          if (row.focus?.id !== root.id || unavailable.has(row.status)) continue;
          for (const service of arr(row.services)) {
            if (service.id && service.id === service.navigationId && !unavailable.has(service.status))
              navigation.add(service.id);
          }
        }
      for (const item of arr(tech.serviceModuleMeasureLinks)) {
        if (!item.serviceId || unavailable.has(item.status)) continue;
        const scope = window.sapdDisplay?.serviceScopeCode?.(item.serviceCode);
        const service = make("service", item.serviceId, item.serviceName, item.serviceCode, {
          color: palette(scope, shades.service),
          scope,
          canOpen: navigation.has(item.serviceId),
        });
        if (!service) continue;
        link(root, service, point ? "关联技术服务" : "经关注点关联", !point);
        if (!point)
          for (const o of arr(item.scopes))
            link(service, make("scope", o.id, title(o), o.code, { color: palette(o.code, shades.scope) }), "适用作用域");
        for (const o of arr(item.modules)) link(service, make("module", o.id, title(o), o.code), "关联模块");
        for (const o of arr(item.measures)) link(service, make("measure", o.id, title(o), o.code), "关联措施");
      }
      for (const o of Object.values(mg.workFunctionsByLayer || {}).flat())
        link(root, make("duty", o.id, title(o), o.code), point ? "关联职能" : "经关注点关联职能", true);
      for (const o of arr(mg.securityWorks))
        link(root, make("work", o.id, title(o), o.code), point ? "关联安全工作" : "经关注点关联安全工作", !point);
      for (const group of arr(mg.processTree)) {
        const obj = group.l2ProcessGroup,
          process =
            typeof obj === "string" ? make("process", group.id, obj) : make("process", obj?.id, title(obj), obj?.code);
        if (!process) continue;
        link(root, process, point ? "关联流程组" : "经关注点关联流程组", true);
        for (const p of arr(group.l3Processes)) {
          const child = make("process", p.id, title(p), p.code);
          if (!child) continue;
          link(process, child, "包含流程");
          for (const a of arr(p.activities))
            if (a.status !== "missing") link(child, make("process", a.id, title(a), a.code), "包含活动");
        }
      }
      const controls = new Map();
      for (const control of arr(std.controls)) {
        const code = control.frameworkCode;
        if (
          !code ||
          !control.id ||
          !displayValue(control.originalControlId || control.code) ||
          !displayValue(title(control))
        )
          continue;
        if (!controls.has(code)) controls.set(code, new Map());
        controls.get(code).set(control.id, control);
      }
      for (const f of arr(std.frameworks)) {
        const group = controls.get(f.frameworkCode || f.code);
        if (!group?.size) continue;
        const framework = make("standard", f.id, title(f), f.code, { count: group.size });
        if (!framework) continue;
        link(root, framework, point ? "经控制项关联" : "经关注点和控制项关联", true);
        for (const c of group.values())
          link(
            framework,
            make("control", c.id, title(c), c.originalControlId || c.code, { owner: framework.key }),
            "包含控制项",
          );
      }
    }
    for (const n of nodes.values()) {
      n.family = ["module", "measure", "scope", "service"].includes(n.kind)
        ? "技术"
        : ["process", "work", "duty"].includes(n.kind)
          ? "管理"
          : ["control", "standard"].includes(n.kind)
            ? "标准"
            : "能力";
      n.shared = ["module", "measure"].includes(n.kind) && n.neighbors.size > 1;
    }
    return { root, nodes, edges: [...edges.values()], cap, point };
  }
  let ctx;
  function strWidth(s, size = 12) {
    if (!ctx) ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return Array.from(s).length * size;
    ctx.font = "540 " + size + 'px -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif';
    return Math.ceil(ctx.measureText(s).width);
  }
  function caption(n) {
    const title = n.label;
    if (n.kind === "root") return [n.code || title];
    if (n.kind === "control") return [n.code && n.code.length < 28 ? n.code : title.slice(0, 15)];
    if (n.kind === "standard") {
      if (/^GB\/T /.test(title)) return [title.split(" ").slice(0, 2).join(" ")];
      if (/^NIST SP /.test(title)) return [title.replace(" Rev.", "\u00a0Rev.")];
      if (/^NIST Cybersecurity/.test(title)) return ["NIST CSF " + title.split(" ").at(-1)];
    }
    if (n.kind === "focus") return [n.code || title];
    if (strWidth(title) < 118) return [title];
    const parts = title.split(/(?=[（(])/);
    if (parts.length === 2 && parts.every((t) => strWidth(t) < 140)) return parts;
    const letters = Array.from(title),
      mid = Math.ceil(letters.length / 2);
    if (strWidth(title) > 244) return [letters.slice(0, 9).join(""), letters.slice(9, 17).join("") + "…"];
    return [letters.slice(0, mid).join(""), letters.slice(mid).join("")];
  }
  const classes = { 技术: "技术服务与支撑", 管理: "职能与流程", 标准: "标准与控制项", 能力: "能力与关注点" };
  const familyColors = { 技术: "#1980dc", 管理: "#188e7c", 标准: "#c48b23", 能力: "#715ecf" };
  const layoutCache = new Map();
  function initGeometry(nodes, root) {
    for (const n of nodes) {
      n.r =
        n === root
          ? 27
          : n.kind === "service" || n.kind === "standard" || n.shared
            ? 16
            : n.kind === "scope"
              ? 14
              : n.kind === "control"
                ? 10
                : 12;
      n.lines = caption(n);
      if (n.lines.length === 2 && /^[\x20-\x7f]+$/.test(n.label)) {
        const words = n.label.split(" ");
        if (words.length >= 2) {
          let best = Infinity;
          for (let i = 1; i < words.length; i++) {
            const a = words.slice(0, i).join(" "),
              b = words.slice(i).join(" ");
            const score = Math.max(strWidth(a), strWidth(b));
            if (score < best) {
              best = score;
              n.lines = [a, b];
            }
          }
        }
      }
      n.w = n.tw = Math.max(n.r * 2 + 12, ...n.lines.map((t) => strWidth(t, n === root ? 14 : 12) + 14));
      n.th = n.lines.length * 15 + 5;
    }
  }
  function arrange(nodes, edges, root, w, h, extra) {
    // Keep the dense router's desktop proportions when the drawer frees up space.
    // The actual canvas still owns framing and can use the additional width.
    const placement = components.CapabilityNetworkPlacement;
    const dense = extra && placement.dense(Layout.family(nodes, edges, root), root, edges.length - nodes.length + 1);
    const planWidth = dense ? Math.max(520, w - extra) : w;
    const hash = JSON.stringify([
      root.key,
      nodes.map((n) => [n.key, n.tw, n.th, n.r]),
      edges.map((e) => [e.a.key, e.b.key]),
      planWidth,
      h,
    ]);
    let result = layoutCache.get(hash);
    if (result) {
      Layout.load(nodes, edges, result.state);
      return { ...result.plane };
    }
    const plane = Layout.plan(nodes, edges, root, planWidth, h);
    layoutCache.set(hash, { state: Layout.save(nodes, edges), plane: { ...plane } });
    if (layoutCache.size > 12) layoutCache.delete(layoutCache.keys().next().value);
    return plane;
  }
  function fillArc(std, items, w, h) {
    const dx = w / 2 - 46,
      dy = h / 2 - 46;
    const gap = Math.min(48, dy * 0.32);
    const len = 4 * (dx + dy) - gap * 2;
    for (let step of [0, 1, 2, 3, 4, 5, 6, 7])
      for (let curve of [0.22, 0, 0.45])
        for (let shift of [0, 0.33, -0.33]) {
          const placed = [std];
          for (let j = 0; j < items.length; j++) {
            const i = (j + Math.floor((items.length * step) / 8)) % items.length;
            const n = items[i];
            let good = null;
            seek: for (let change of [0, -0.13, 0.13, -0.26, 0.26, -0.37, 0.37, -0.51, 0.51]) {
              let q = ((i + 0.5 + shift + change) * len) / items.length + gap;
              let x = -dx,
                y = -q;
              if (q > dy) {
                x = Math.min(dx, q - dy - dx);
                y = -dy;
              }
              if (q > dy + 2 * dx) y = Math.min(dy, q - 2 * dy - 2 * dx);
              if (q > 3 * dy + 2 * dx) x = Math.max(-dx, 3 * dy + 3 * dx - q);
              if (q > 3 * dy + 4 * dx) y = 4 * dy + 4 * dx - q;
              const ratio = 1 - curve + curve / Math.hypot(x / dx, y / dy);
              for (let z of i % 2 ? [1, 0.91, 0.8, 0.67, 0.55, 0.46] : [0.9, 1, 0.77, 0.65, 0.54, 0.46]) {
                for (let side of y < 0 ? [1, 0, 2, 3] : [0, 1, 3, 2]) {
                  const p = Layout.pose(n, std.x + x * ratio * z, std.y + y * ratio * z, side);
                  if (!Layout.vacant(p, placed, w, h)) continue;
                  if (p.x < std.x && p.box.t < std.y + 3 && p.box.b > std.y - 3) continue;
                  if (placed.slice(1).some((m) => Layout.pierces(std, p, m.box, 2) || Layout.pierces(std, m, p.box, 2)))
                    continue;
                  good = p;
                  break seek;
                }
              }
            }
            if (!good) break;
            Object.assign(n, good);
            placed.push(n);
          }
          if (placed.length === items.length + 1) return true;
        }
    return false;
  }
  function blossom(nodes, edges, origin, root, w, h) {
    // Keep the existing network in one piece. Add room on the open side of the
    // selected framework. Its original relationship to the focus remains visible.
    const items = nodes.filter((n) => n.kind === "control"),
      std = edges.find((e) => e.b === items[0]).a;
    const base = nodes.filter((n) => n.kind !== "control" && n !== std);
    const stem = edges.find((e) => e.b === std),
      fixed = edges.filter((e) => e !== stem && e.a !== std);
    const finger = fixed.flatMap(Layout.fragments);
    const center = { x: std.x, y: std.y };
    const pad = 34;
    let ww = Math.max(440, Math.min(w - 26, 510 + items.length * 22)),
      hh = Math.max(330, h - 26);
    let tries = 0;
    // On aggregate L2 views a framework can be much larger than one focus.
    // Start with enough perimeter for those labels, then fit the enlarged view.
    if (items.length > 60) {
      const factor = Math.max(1, items.reduce((sum, n) => sum + n.tw + 12, 0) / (Math.PI * Math.min(ww, hh)));
      ww *= factor;
      hh *= factor;
      tries = 1;
    }
    // Two staggered rings with a gap for the incoming link.
    for (;;) {
      Object.assign(std, Layout.pose(std, ww / 2, hh / 2, 0));
      const placed = [std];
      for (let i = 0; i < items.length; i++) {
        const n = items[i];
        const a = Math.PI * (1.12 + (1.76 * (i + 0.5)) / items.length);
        let opt = null;
        for (let step = 0; step < 19 && !opt; step++) {
          const theta = a + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * 0.028;
          for (let depth of i % 2 ? [1, 0.78, 0.61, 0.46] : [0.78, 1, 0.61, 0.46]) {
            const x = std.x + (ww / 2 - 50) * Math.cos(theta) * depth,
              y = std.y + (hh / 2 - 47) * Math.sin(theta) * depth;
            for (let s of y < std.y ? [1, 0, 2, 3] : [0, 1, 3, 2]) {
              const p = Layout.pose(n, x, y, s);
              if (!Layout.vacant(p, placed, ww, hh)) continue;
              if (placed.slice(1).some((m) => Layout.pierces(std, p, m.box, 2) || Layout.pierces(std, m, p.box, 2)))
                continue;
              opt = p;
              break;
            }
            if (opt) break;
          }
        }
        if (!opt) break;
        Object.assign(n, opt);
        placed.push(n);
      }
      if (placed.length === items.length + 1) break;
      // Use the corners of the available viewport before expanding the canvas.
      // The horizontal gap on the left is reserved for the real incoming edge.
      if (!tries && fillArc(std, items, ww, hh)) break;
      if (!tries) {
        ww = w - 6;
        hh = h - 6;
        if (fillArc(std, items, ww, hh)) break;
        // Prefer short secondary spokes over an empty centre in a large framework.
        // The incoming edge has its own clear horizontal channel to the standard.
        for (const n of items) n.tw = n.w = Math.max(n.r * 2 + 10, n.w - 5);
        const fan = [std, ...items],
          rays = items.map((b) => ({ a: std, b })),
          g = Layout.family(fan, rays, std);
        let packed = false;
        outer: for (let extra of [0, 40, 78, 116, 160, 216, 272]) {
          ww = w - 6 + extra * 0.55;
          hh = h - 6 + extra;
          for (let i = 0; i < 6; i++) {
            if (Layout.pack(fan, rays, std, ww, hh, g, i, null, true) === 0) {
              packed = true;
              break outer;
            }
          }
        }
        if (packed) break;
      }
      if (++tries >= 22) throw Error("Control labels exceed available width");
      ww *= 1.1;
      hh *= 1.11;
    }
    const local = [std, ...items].map((n) => [n, n.x, n.y, n.side]);
    let choice = null;
    for (let dir of [1, -1])
      for (let fraction of [0, 0.23, -0.23, 0.48, -0.48]) {
        const x = dir > 0 ? origin.w + pad + ww / 2 : -pad - ww / 2,
          y = root.y + origin.h * fraction;
        Object.assign(std, Layout.pose(std, x, y, 0));
        const gate = { x: dir > 0 ? origin.w + pad / 2 : -pad / 2, y };
        const path = Layout.solve({ a: stem.a, b: gate }, [...base, gate], finger, origin.w + ww + pad, origin.h, true);
        if (!path) continue;
        let score = Layout.len(center, std) + Math.abs(fraction) * 600;
        for (let j = 1; j < path.length; j++)
          for (let s of finger) if (Layout.intersects(s.a, s.b, path[j - 1], path[j])) score += 1e5;
        if (!choice || choice.score > score) choice = { dir, x, y, path, score };
      }
    if (!choice) throw Error("No branch exit");
    const { dir, x, y, path } = choice;
    for (const [n, cx, cy, side] of local) {
      const facing = dir === -1 && side > 1 ? 5 - side : side;
      Object.assign(n, Layout.pose(n, x + (cx - ww * 0.5) * dir, y + (cy - hh * 0.5), facing));
    }
    // Attach at the nearest outer corridor, retaining the frame's own real edge.
    stem.path = [...path, std];
    for (let e of edges) if (e.a === std) e.path = [std, e.b];
    origin.branch = { x, y, ww, hh, owner: std };
    return origin;
  }
  const svgIcon = (path) =>
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    path +
    '"/></svg>';
  // render returns HTML before setHtml replaces the old pane. Consume the pending
  // model on mount. A discarded render cannot retain DOM or an unbounded history.
  const entry = new Map();
  const mounted = new WeakMap();
  let epoch = 0;
  function render(input) {
    const model = network(input);
    if (!model) return '<section class="preview-table-empty"><strong>当前对象的关系图谱暂不可用</strong></section>';
    const uid = String(++epoch);
    entry.set(uid, model);
    if (entry.size > 2) entry.delete(entry.keys().next().value);
    return '<section data-net-id="' + uid + '" class="net51" aria-label="能力关系图谱"></section>';
  }
  function mount(container, restore) {
    const box = $(".net51[data-net-id]", container);
    if (!box || mounted.has(box)) return;
    const model = entry.get(box.dataset.netId);
    if (!model) return;
    entry.delete(box.dataset.netId);
    const origin = restore?.root === model.root.key && restore?.type === model.root.category ? restore : null;
    mounted.set(box, attach(box, model, origin));
  }
  function dispose(container) {
    const box = $(".net51[data-net-id]", container);
    if (!box) return;
    entry.delete(box.dataset.netId);
    mounted.get(box)?.dispose();
    mounted.delete(box);
  }
  function capture(service) {
    const box = service?.closest?.(".net51[data-net-id]");
    return mounted.get(box)?.capture();
  }
  const command = (act, icon, label) =>
    '<button type="button" data-do="' + act + '" title="' + label + '" aria-label="' + label + '">' + icon + "</button>";
  function attach(box, model, restore) {
    const { root, nodes, edges, cap } = model;
    const groups = [...new Set([...nodes.values()].filter((n) => n !== root).map((n) => n.family))];
    let keepZoom = false,
      beforeOpen = null,
      local = null;
    let visible = [],
      links = [],
      active = null,
      zoom = 1,
      tx = 0,
      ty = 0,
      plane,
      disable = new Set(),
      opened = new Set(),
      pins = new Map(),
      gesture = null,
      hot = null,
      traced = null,
      fitting = false,
      replacing = false;
    if (cap && groups.includes("技术")) disable = new Set(groups.filter((g) => g !== "技术"));
    if (restore) {
      disable = new Set(groups.filter((g) => restore.disabled.includes(g)));
      if (disable.size === groups.length) disable.clear();
      pins = new Map(restore.pins.filter(([key]) => nodes.has(key)));
      local = nodes.get(restore.local);
      active = nodes.get(restore.active);
      beforeOpen = restore.beforeOpen;
      const framework = nodes.get(restore.opened);
      if (framework?.kind === "standard" && !disable.has(framework.family)) opened.add(framework.key);
      box.classList.toggle("net-full", restore.full && (!restore.expanded || opened.size > 0));
      box.classList.toggle("expanded52", restore.expanded && opened.size > 0);
    }
    box.innerHTML =
      '<header class="net-tools"><button type="button" data-do="back" hidden>‹ 收起控制项</button><div class="net-filters">' +
      groups
        .map(
          (f) =>
            '<button type="button" data-family="' +
            f +
            '" style="--dot:' +
            familyColors[f] +
            '" aria-pressed="' +
            !disable.has(f) +
            '"><i></i>' +
            classes[f] +
            "</button>",
        )
        .join("") +
      '</div><div class="net-commands"><button type="button" data-do="restore" hidden>重置布局</button>' +
      command("out", svgIcon("M5 12h14"), "缩小") +
      command("reset", svgIcon("M8 3H3v5M16 3h5v5M21 16v5h-5M8 21H3v-5M9 12h6M12 9v6") + "全图", "适配全图") +
      command("home", svgIcon("M4 12h3m10 0h3M12 4v3m0 10v3M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0") + "1:1", "按原比例回到中心") +
      command("in", svgIcon("M5 12h14M12 5v14"), "放大") +
      command("full", svgIcon("M4 10V4h6M14 4h6v6M4 14v6h6M20 14v6h-6"), "切换全屏") +
      '</div></header><div class="net-surface" tabindex="-1"><svg class="net-drawing" xmlns="http://www.w3.org/2000/svg" aria-label="' +
      esc(root.label) +
      '的关联对象"><g class="net-world"></g></svg><output class="net-hint" hidden></output></div><div class="net-float" hidden></div>';
    const area = $(".net-surface", box),
      world = $(".net-world", box),
      svg = $(".net-drawing", box),
      tip = $(".net-hint", box),
      info = $(".net-float", box);
    const pool = [...nodes.values()];
    function transform() {
      world.setAttribute("transform", "translate(" + tx + " " + ty + ") scale(" + zoom + ")");
    }
    function glyph(n, i) {
      const primary = n === root || root.neighbors.has(n);
      const radius = n === root ? 19 : primary ? 9.5 : n.shared ? 7 : n.kind === "control" ? 5 : 6;
      const fill = primary ? "var(--hue)" : `color-mix(in srgb, var(--hue) ${n.shared ? 36 : 20}%, white)`;
      const shield = n === root
        ? '<path d="M0 -10 L-8.5 -6.4 V0 Q-8.5 6 0 10 Q8.5 6 8.5 0 V-6.4 Z M-4 0l3 3 5-6" fill="none" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
        : "";
      const via = n.kind === "standard" ? n.count : 0;
      const selected = opened.has(n.key);
      const badge = via
        ? `<g transform="translate(16 -11)"><rect x="-11" y="-8" width="22" height="16" rx="8" fill="#fff7e6" stroke="#dfbd83"/>
            <text text-anchor="middle" y="3.5" class="net-number">${selected ? "−" : "+" + via}</text></g>`
        : "";
      return `<g class="net-node n-${n.kind}${n.shared ? " shared" : ""}" data-node="${i}" data-kind="${n.kind}"
          data-key="${esc(n.key)}" tabindex="0" role="button"
          aria-label="${esc((n.category || names[n.kind]) + " " + n.label + (via ? "，" + via + " 项控制" : ""))}"
          ${via ? 'aria-expanded="' + selected + '"' : ""}
          style="--hue:${esc(n.color)}" transform="translate(${n.x} ${n.y})">
        <circle class="net-halo" r="${radius + 3.5}"/>
        <circle class="net-dot${primary ? "" : " leaf"}" r="${radius}" fill="${fill}"/>${shield}
        <circle class="net-core" r="${n.r}" stroke-width="${n === root ? 20 : 10}"/>
        ${badge}<circle class="pin52" cx="${0.8 * radius}" cy="${0.8 * radius}" r="3.4"/>
        <g class="net-label" transform="translate(${n.lx} ${n.ly})">
          <rect x="${-n.w / 2}" y="-1" width="${n.w}" height="${n.lines.length * 15 + 4}" rx="6"/>
          ${n.lines.map((s, l) => `<text x="0" y="${12 + 15 * l}" text-anchor="middle">${esc(s)}</text>`).join("")}
        </g></g>`;
    }
    function draw(view) {
      if (!area.clientWidth || !area.clientHeight) return;
      // Replacing a focused SVG subtree may synchronously fire focusout.
      // Ignore that transient event until the new nodes and links are bound.
      replacing = true;
      gesture = null;
      clearTimeout(pendingOpen);
      for (const n of visible) n.el = null;
      for (const edge of links) edge.el = null;
      visible = pool.filter((n) => n === root || (!disable.has(n.family) && (!n.owner || opened.has(n.owner))));
      if (local) {
        const adjacent = new Set(
          edges.filter((e) => e.a === local || e.b === local).map((e) => (e.a === local ? e.b : e.a)),
        );
        visible = [local, ...visible.filter((n) => n !== local && adjacent.has(n))];
      }
      const keep = new Set(visible);
      if (active && !keep.has(active)) {
        active = null;
        details(null);
      }
      links = edges.filter((e) => keep.has(e.a) && keep.has(e.b) && (!local || e.a === local || e.b === local));
      const w = area.clientWidth,
        h = area.clientHeight;
      initGeometry(visible, local || root);
      const core = visible.filter((n) => n.kind !== "control"),
        basic = links.filter((e) => e.b.kind !== "control");
      const gained = local || box.classList.contains("net-full") ? 0 : components.AdaptiveUiScale?.navigationGain;
      plane = arrange(core, basic, local || root, w, h, gained);
      if (visible.length > core.length) blossom(visible, links, plane, root, w, h);
      if (pins.size && !plane.branch && !local)
        for (const [key, v] of pins) {
          const n = visible.find((q) => q.key === key);
          if (n) Layout.moveClear(n, { x: v.x * plane.w, y: v.y * plane.h }, visible, links, plane.w, plane.h, 85, true);
        }
      measured = [w, h];
      fullscreen = box.classList.contains("net-full");
      svg.setAttribute("viewBox", "0 0 " + w + " " + h);
      if (restore || view) {
        restoreView(restore || view);
      } else if (!keepZoom) {
        // The packing rectangle includes spare routing space. Standard branches
        // keep their 1:1 labels even when that margin extends outside the pane.
        centre(plane.branch ? plane.branch.owner.count > 60 && fullscreen : local ? false : "auto");
      }
      keepZoom = false;
      world.innerHTML = '<g class="net-lines"></g>' + visible.map(glyph).join("");
      all("[data-node]", world).forEach((el, i) => {
        visible[i].el = el;
      });
      applyPaths();
      replacing = false;
      transform();
      highlight(active || (!tip.hidden && keep.has(hot) ? hot : null));
      bar();
      if (active) details(active);
      if (restore) {
        info.scrollTop = restore.scroll;
        restore = null;
      }
      box.dataset.ready = "1";
    }
    function wire(e) {
      return e.path.map((p, i) => (i ? "L" : "M") + p.x + " " + p.y).join(" ");
    }
    function applyPaths() {
      const routed = Layout.cut(links);
      $(".net-lines", world).innerHTML = links
        .map((e, i) => {
          let d = wire(e),
            tone = e.a === root ? e.b.color : e.a.color;
          const bridge = routed.crossed.has(e) ? `<path class="bridge52" stroke="#fafcff" d="${d}" fill="none"/>` : "";
          return bridge + `<path data-edge="${i}" d="${d}" stroke="${tone}" fill="none"/>`;
        })
        .join("");
      all("[data-edge]", world).forEach((el, i) => {
        links[i].el = el;
      });
    }
    function bar() {
      const back = $("[data-do=back]", box);
      $("[data-do=restore]", box).hidden = !pins.size || !!(plane.branch || local);
      back.hidden = !(plane.branch || local);
      $(".net-filters", box).hidden = !back.hidden;
      box.classList.toggle("branch52", !back.hidden);
      back.innerHTML = svgIcon("M14.5 5 7.5 12l7 7") + (local ? "返回全图" : "收起控制项");
      back.title = local ? "返回全图" : plane.branch ? "收起 " + plane.branch.owner.label : "";
      for (const v of visible) v.el?.classList.toggle("pinned52", !local && pins.has(v.key));
    }
    function viewport() {
      if (!plane) return null;
      return { zoom, tx, ty, fitting, w: plane.w, h: plane.h, width: size[0], height: size[1] };
    }
    function restoreView(view) {
      if (view.fitting) return centre(view.fitting);
      if (!view.w || !view.h) return centre();
      fitting = false;
      zoom = view.zoom;
      // Retain the pan relative to the graph centre when the pane changes size.
      tx = view.tx + (area.clientWidth - view.width - (plane.w - view.w) * zoom) / 2;
      ty = view.ty + (area.clientHeight - view.height - (plane.h - view.h) * zoom) / 2;
    }
    function centre(fit = false) {
      fitting = fit;
      const w = area.clientWidth,
        h = area.clientHeight;
      const b = plane.branch || (fit && !local
        ? components.CapabilityNetworkPlacement.framing(visible, links, plane, w, h)
        : { x: plane.w / 2, y: plane.h / 2, ww: plane.w, hh: plane.h });
      zoom = fit ? Math.min(w / b.ww, h / b.hh, 1) : 1;
      // Keep labels readable on first open. Explicit "全图" may go smaller.
      if (fit === "auto") zoom = Math.max(0.72, zoom);
      tx = w / 2 - b.x * zoom;
      ty = h / 2 - b.y * zoom;
    }
    function collapse() {
      const std = local || plane.branch?.owner;
      if (!std) return;
      local = null;
      opened.clear();
      active = null;
      details(null);
      tip.hidden = true;
      if (box.classList.contains("expanded52")) {
        box.classList.remove("expanded52", "net-full");
        size = [area.clientWidth, area.clientHeight];
      }
      draw();
      std.el?.focus({ preventScroll: true });
      highlight(null);
      if (beforeOpen) {
        restoreView(beforeOpen);
        transform();
        beforeOpen = null;
      }
    }
    function relocate(n, p) {
      if (!Layout.moveClear(n, p, visible, links, plane.w, plane.h, 155, true)) return;
      pins.set(n.key, { x: n.x / plane.w, y: n.y / plane.h });
      n.el.setAttribute("transform", "translate(" + n.x + " " + n.y + ")");
      const label = $(".net-label", n.el);
      label.setAttribute("transform", "translate(" + n.lx + " " + n.ly + ")");
      applyPaths();
      highlight(active);
      bar();
    }
    const incident = (n) => links.filter((e) => e.a === n || e.b === n);
    const peerOf = (n) => active?.neighbors.has(n) && incident(active).some((e) => e.a === n || e.b === n) ? n : null;
    function highlight(n, peer = null) {
      hot = n;
      traced = peer;
      const bright = [];
      const relevant = new Set(n ? [n] : []);
      for (const e of links) {
        const match = n && (e.a === n || e.b === n) && (!peer || e.a === peer || e.b === peer);
        if (match) {
          bright.push(e);
          relevant.add(e.a);
          relevant.add(e.b);
        }
        e.el.classList.toggle("hot", !!match);
      }
      for (let v of visible) {
        if (v.kind !== "standard" && v.el.getAttribute("aria-pressed") !== String(v === active))
          v.el.setAttribute("aria-pressed", String(v === active));
        v.el.classList.toggle(
          "fade",
          n ? !relevant.has(v) : !!plane.branch && v !== plane.branch.owner && v.kind !== "control",
        );
        v.el.classList.toggle("hot", v === n);
        v.el.classList.toggle("traced", v === peer);
      }
      world.classList.toggle("tracing", !!n);
      $(".hot52", world)?.remove();
      if (!n) return;
      const overlay = document.createElementNS("http://www.w3.org/2000/svg", "g");
      overlay.setAttribute("class", "hot52");
      overlay.innerHTML = bright.map((e) =>
        `<path fill="none" stroke="${e.a === root ? e.b.color : e.a.color}" d="${wire(e)}"/>`).join("");
      world.insertBefore(overlay, visible[0].el);
      const status = $(".net-trace", info);
      if (status) status.textContent = peer
        ? describeRelation(n, bright[0], peer) + "　" + peer.label
        : "按 ← → 逐条查看关联";
    }
    function describeRelation(n, edge, other) {
      if (n.shared) return "关联服务";
      if (edge.a === n) return edge.rel;
      if (other === root) {
        if (edge.rel === "包含") return "所属" + root.category;
        return cap && edge.via ? "经关注点关联能力" : "关联" + root.category;
      }
      if (n.kind === "scope") return "适用服务";
      if (n.kind === "control") return "所属标准";
      if (edge.rel.startsWith("包含")) return "所属" + (names[other.kind] || other.category);
      return "关联服务";
    }
    function details(n) {
      info.hidden = !n;
      if (!n) {
        info.replaceChildren();
        return;
      }
      const near = incident(n);
      const grouped = new Map();
      for (const e of near) {
        const other = e.a === n ? e.b : e.a;
        const relation = describeRelation(n, e, other);
        if (!grouped.has(relation)) grouped.set(relation, []);
        grouped.get(relation).push(other.label);
      }
      const rows = [...grouped.entries()]
        .map(([k, values]) => "<p>" + esc(k) + "　" + esc(values.join("、")) + "</p>")
        .join("");
      const focus = !plane.branch && !local && near.length > 1 && near.length < links.length
        ? `<button type="button" class="net-more local52" data-do="local">${near.some((e) => e.via) ? "聚焦相邻节点" : "聚焦直接关联"} ›</button>`
        : "";
      const service = n.kind === "service" && n.canOpen
        ? `<button type="button" class="net-more" data-shell-service-id="${esc(n.id)}"
            data-capability-relation-focus-id="${esc(root.id)}">查看服务详情 ›</button>`
        : "";
      const trace = near.length > 1 ? '<output class="net-trace">按 ← → 逐条查看关联</output>' : "";
      info.innerHTML = `<span class="net-type" style="color:${n.color}">${esc(n.category || names[n.kind])}</span>
        ${n.code && n.kind !== "standard" ? "<small>" + esc(n.code) + "</small>" : ""}
        ${command("close", "×", "关闭详情")}<strong>${esc(n.label)}</strong>${focus}${trace}${rows}${service}`;
      info.classList.toggle("left", n.x * zoom + tx > area.clientWidth * 0.5);
    }
    function select(n) {
      tip.hidden = true;
      if (!n) {
        active = null;
        details(null);
        highlight(null);
        return;
      }
      if (n.kind === "standard" && !local) {
        if (opened.has(n.key)) {
          collapse();
          return;
        }
        if (!plane.branch) beforeOpen = viewport();
        opened.clear();
        opened.add(n.key);
        active = null;
        details(null);
        zoom = 1;
        tx = ty = 0;
        draw();
        const boxRect = area.getBoundingClientRect();
        const clipped = visible.some((v) => {
          if (v.kind !== "control") return false;
          const r = v.el.getBoundingClientRect();
          return r.top < boxRect.top || r.left < boxRect.left || r.right > boxRect.right || r.bottom > boxRect.bottom;
        });
        if (clipped && !box.classList.contains("net-full")) {
          box.classList.add("net-full", "expanded52");
          size = [area.clientWidth, area.clientHeight];
          draw();
        }
        n.el.focus({ preventScroll: true });
        return;
      }
      active = active === n ? null : n;
      highlight(active);
      details(active);
    }
    function at(e) {
      const g = e.target.closest("[data-node]");
      return g ? visible[Number(g.dataset.node)] : null;
    }
    function point(e) {
      const b = area.getBoundingClientRect();
      return {
        x: ((e.clientX - b.left) * area.clientWidth) / b.width,
        y: ((e.clientY - b.top) * area.clientHeight) / b.height,
      };
    }
    function scaleTo(k, p = { x: area.clientWidth / 2, y: area.clientHeight / 2 }) {
      fitting = false;
      const next = clamp(zoom * k, 0.22, 3.8);
      tx = p.x - ((p.x - tx) * next) / zoom;
      ty = p.y - ((p.y - ty) * next) / zoom;
      zoom = next;
      transform();
      tip.hidden = true;
    }
    area.onwheel = (e) => {
      e.preventDefault();
      scaleTo(Math.exp(-e.deltaY * 0.0025), point(e));
    };
    area.onpointerdown = (e) => {
      if (e.button !== 0 || gesture || !plane) return;
      clearTimeout(pendingOpen);
      const target = at(e),
        p = point(e);
      gesture = { id: e.pointerId, n: target, start: p, x: target?.x ?? tx, y: target?.y ?? ty, moved: false };
      (target?.el || area).focus({ preventScroll: true });
      (target?.el || area).setPointerCapture(e.pointerId);
    };
    area.onpointermove = (e) => {
      if (!plane || (gesture && gesture.id !== e.pointerId)) return;
      const p = point(e);
      if (gesture) {
        const { start, x, y, n } = gesture,
          dx = p.x - start.x,
          dy = p.y - start.y;
        if (!gesture.moved && Math.hypot(dx, dy) < 4) return;
        gesture.moved = true;
        tip.hidden = true;
        if (!n || plane.branch || local || n === root) {
          fitting = false;
          tx = (n ? (gesture.ox ??= tx) : x) + dx;
          ty = (n ? (gesture.oy ??= ty) : y) + dy;
          transform();
          return;
        }
        const aim = { x: x + dx / zoom, y: y + dy / zoom };
        if (!gesture.last || Layout.len(gesture.last, aim) > 5) {
          gesture.last = aim;
          relocate(n, aim);
        }
        return;
      }
      const n = at(e);
      const peer = peerOf(n);
      if (active && peer !== traced) highlight(active, peer);
      if (!active && hot !== n) highlight(n);
      if (!n || active) {
        tip.hidden = true;
        return;
      }
      const labels = new Set(
        links
          .filter((v) => v.a === n || v.b === n)
          .map((e) => (e.a === n ? e.rel : e.a === root ? e.rel : "关联" + (names[e.a.kind] || root.category))),
      );
      const msg = [
        n.label,
        n.code && n.kind !== "standard" ? n.code : "",
        n.kind === "standard"
          ? n.count + " 项控制" + (local ? "" : opened.has(n.key) ? " · 点击收起" : " · 点击展开")
          : [...labels].join(" · "),
      ]
        .filter(Boolean)
        .join("　");
      if (tip.textContent !== msg) tip.textContent = msg;
      tip.hidden = false;
      tip.style.left = clamp(p.x + 12, 6, area.clientWidth - tip.offsetWidth - 6) + "px";
      tip.style.top = clamp(p.y - 52, 4, area.clientHeight - tip.offsetHeight - 4) + "px";
    };
    let pendingOpen;
    area.onpointerup = (e) => {
      const g = gesture;
      if (!g || g.id !== e.pointerId) return;
      gesture = null;
      if (g.moved) {
        highlight(active);
        return;
      }
      // A standard normally redraws the graph on the first click. Defer a pinned
      // one briefly so the second click can still unpin that same DOM element.
      if (g.n?.kind === "standard" && pins.has(g.n.key) && !plane.branch && !local) {
        clearTimeout(pendingOpen);
        pendingOpen = setTimeout(() => {
          if (box.isConnected && visible.includes(g.n)) select(g.n);
        }, 350);
      } else select(g.n);
    };
    area.ondblclick = (e) => {
      clearTimeout(pendingOpen);
      const n = at(e);
      if (n && !local && !plane.branch && pins.delete(n.key)) {
        keepZoom = true;
        active = null;
        details(null);
        draw();
      }
    };
    area.onpointercancel = (e) => {
      if (gesture?.id === e.pointerId) gesture = null;
    };
    area.onpointerleave = () => {
      tip.hidden = true;
      if (!gesture) highlight(active);
    };
    function focusNode(e) {
      const n = at(e);
      if (!n) return;
      // A pointer may inherit :focus-visible from the previous keyboard focus.
      // Do not pan before select() captures the original viewport on pointerup.
      if (!gesture && fitting !== true && n.el.matches(":focus-visible")) {
        const a = n.el.getBoundingClientRect(),
          b = area.getBoundingClientRect();
        if (!b.width || !b.height) return;
        const dx = ((Math.max(0, b.left + 8 - a.left) - Math.max(0, a.right + 8 - b.right)) * area.clientWidth) / b.width;
        const dy = ((Math.max(0, b.top + 8 - a.top) - Math.max(0, a.bottom + 8 - b.bottom)) * area.clientHeight) / b.height;
        if (dx || dy) {
          // Keep the keyboard-revealed position on return from a local graph or service.
          fitting = false;
          tx += dx;
          ty += dy;
          transform();
        }
      }
      highlight(active || n, peerOf(n));
    }
    function blurNode() {
      if (!replacing) highlight(active);
    }
    area.addEventListener("focusin", focusNode);
    area.addEventListener("focusout", blurNode);
    function closeDetails() {
      if (area.contains(document.activeElement) || info.contains(document.activeElement))
        active?.el?.focus({ preventScroll: true });
      select(null);
    }
    box.onkeydown = (e) => {
      clearTimeout(pendingOpen);
      if (e.key === "Tab" && box.classList.contains("net-full")) {
        const targets = all("button,[data-node]", box).filter((el) => !el.closest("[hidden]") && el.getClientRects().length);
        const first = targets[0],
          last = targets.at(-1);
        if ((e.shiftKey && e.target === first) || (!e.shiftKey && e.target === last)) {
          e.preventDefault();
          (e.shiftKey ? last : first)?.focus({ preventScroll: true });
        }
      }
      if (e.key === "Escape") {
        if (active) closeDetails();
        else if (plane?.branch || local) collapse();
        else if (box.classList.contains("net-full")) box.classList.remove("net-full");
        else return;
        e.preventDefault();
        e.stopPropagation();
      } else if (active && at(e) && !e.altKey && !e.metaKey && !e.ctrlKey && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
        const near = incident(active).map((edge) => edge.a === active ? edge.b : edge.a);
        if (!near.length) return;
        e.preventDefault();
        e.stopPropagation();
        const i = near.indexOf(at(e));
        const next = e.key === "ArrowRight" ? (i + 1) % near.length : (i <= 0 ? near.length : i) - 1;
        near[next].el.focus({ preventScroll: true });
      } else if (at(e) && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        e.stopPropagation();
        select(at(e));
      }
    };
    box.onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      clearTimeout(pendingOpen);
      const d = b.dataset;
      if (d.family) {
        if (disable.has(d.family)) disable.delete(d.family);
        else if (groups.length - disable.size > 1) disable.add(d.family);
        else disable.clear();
        for (const key of all("[data-family]", box))
          key.setAttribute("aria-pressed", String(!disable.has(key.dataset.family)));
        active = null;
        details(null);
        zoom = 1;
        tx = ty = 0;
        draw();
      } else if (d.do === "full") {
        if (box.classList.contains("expanded52")) {
          collapse();
          return;
        }
        box.classList.toggle("net-full");
        b.focus();
      } else if (d.do === "reset") {
        centre(true);
        transform();
      } else if (d.do === "home") {
        centre();
        transform();
      } else if (d.do === "back") collapse();
      else if (d.do === "local" && active && !local && !plane.branch) {
        beforeOpen = viewport();
        local = active;
        active = null;
        tip.hidden = true;
        details(null);
        draw();
        local.el.focus({ preventScroll: true });
        highlight(null);
      } else if (d.do === "restore") {
        keepZoom = true;
        active = null;
        pins.clear();
        details(null);
        draw();
      } else if (d.do === "in") scaleTo(1.2);
      else if (d.do === "out") scaleTo(1 / 1.2);
      else if (d.do === "close") closeDetails();
    };
    let size = [area.clientWidth, area.clientHeight], measured = size;
    let timer, fullscreen;
    const resize = new ResizeObserver(() => {
      if (!box.isConnected) {
        resize.disconnect();
        return;
      }
      if (!area.clientWidth || !area.clientHeight) return;
      if (Math.abs(size[0] - area.clientWidth) < 2 && Math.abs(size[1] - area.clientHeight) < 2) return;
      clearTimeout(timer);
      const switching = fullscreen !== box.classList.contains("net-full");
      timer = setTimeout(() => {
        if (!box.isConnected || !area.clientWidth || !area.clientHeight) return;
        if (size[0] === area.clientWidth && size[1] === area.clientHeight) return;
        const view = viewport();
        size = [area.clientWidth, area.clientHeight];
        // A small resize needs a new viewport, not another layout. Compare with
        // the last planned size so incremental changes cannot drift indefinitely.
        if (!switching && view && !plane.branch && size.every((v, i) => Math.abs(v - measured[i]) < 24)) {
          svg.setAttribute("viewBox", "0 0 " + size.join(" "));
          restoreView(view);
          transform();
          return;
        }
        // A resize rebuilds both SVG nodes and the detail controls. Keep the actual
        // focus owner, which can differ from the node with an open detail panel.
        const focused = document.activeElement;
        const node = visible.find((item) => item.el === focused);
        const detailAction = info.contains(focused) ? focused.dataset.do : "";
        const service = info.contains(focused) && focused.dataset.shellServiceId;
        const scroll = info.scrollTop;
        draw(view);
        if (active) info.scrollTop = scroll;
        const next = node?.el || all("button", info).find((button) =>
          (detailAction && button.dataset.do === detailAction) || (service && button.dataset.shellServiceId === service));
        next?.focus({ preventScroll: true });
      }, switching ? 0 : links.length >= 30 ? 180 : 70);
    });
    resize.observe(area);
    draw();
    return {
      capture() {
        return {
          root: root.key,
          type: root.category,
          active: active?.key,
          disabled: [...disable],
          local: local?.key,
          full: box.classList.contains("net-full"),
          expanded: box.classList.contains("expanded52"),
          opened: plane?.branch?.owner?.key,
          pins: [...pins],
          beforeOpen,
          ...viewport(),
          scroll: info.scrollTop,
        };
      },
      dispose() {
        resize.disconnect();
        clearTimeout(pendingOpen);
        clearTimeout(timer);
        box.onclick = box.onkeydown = null;
        area.removeEventListener("focusin", focusNode);
        area.removeEventListener("focusout", blurNode);
        area.onwheel =
          area.onpointerdown =
          area.onpointermove =
          area.onpointerup =
          area.onpointercancel =
          area.onpointerleave =
          area.ondblclick =
            null;
      },
    };
  }
  components.CapabilityNetwork = { render, mount, capture, dispose };
})();
