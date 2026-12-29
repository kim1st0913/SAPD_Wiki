/* R5.2. All inputs are visible business nodes and the selected projection's own links.
   Coordinates in local CSS pixels. Geometry is deterministic, no stored object positions. */
(function () {
  "use strict";
  const components = (window.sapdComponents = window.sapdComponents || {});
  const api = {};
  const PI = Math.PI,
    tau = PI * 2,
    sq = (x) => x * x,
    len = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clip = (v, l, r) => Math.max(l, Math.min(r, v));
  const mix = (a, b, t) => ({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
  const point = (x, y) => ({ x, y });
  const rect = (l, t, r, b) => ({ l, t, r, b });
  const meet = (a, b, pad = 0) => a.l < b.r + pad && a.r + pad > b.l && a.t < b.b + pad && a.b + pad > b.t;
  function pierces(a, b, r, pad = 0) {
    return segmentHitsBox(a.x, a.y, b.x, b.y, r, pad);
  }
  function segmentHitsBox(ax, ay, bx, by, r, pad) {
    const l = r.l - pad,
      t = r.t - pad,
      u = r.r + pad,
      v = r.b + pad;
    if ((ax < l && bx < l) || (ax > u && bx > u) || (ay < t && by < t) || (ay > v && by > v)) return false;
    const dx = bx - ax,
      dy = by - ay;
    if (!dx || !dy) return true;
    const x0 = (l - ax) / dx,
      x1 = (u - ax) / dx,
      y0 = (t - ay) / dy,
      y1 = (v - ay) / dy;
    return Math.max(0, Math.min(x0, x1), Math.min(y0, y1)) <= Math.min(1, Math.max(x0, x1), Math.max(y0, y1));
  }
  function intersects(a, b, c, d) {
    return crossing(b.x - a.x, b.y - a.y, d.x - c.x, d.y - c.y, c.x - a.x, c.y - a.y);
  }
  function crossing(x, y, u, v, p, q) {
    const z = x * v - y * u;
    if (Math.abs(z) < 1e-7) return false;
    const ta = (p * v - q * u) / z,
      tb = (p * y - q * x) / z;
    return ta > 1e-6 && ta < 0.999999 && tb > 1e-6 && tb < 0.999999;
  }
  function pose(n, x, y, side) {
    // The footprint encloses the icon, label, halo and count, including actual text width.
    const w = n.tw,
      h = n.th,
      r = n.r,
      badge = n.kind === "standard",
      pad = r + 4;
    let lx = 0,
      ly = pad + 1;
    if (side === 1) ly = -pad - h - 1;
    if (side === 2 || side === 3) {
      lx = (side === 2 ? -1 : 1) * (pad + w / 2 + 3);
      ly = -h / 2;
    }
    const l = Math.min(-pad, lx - w / 2),
      t = Math.min(-pad, ly - 2, badge ? -24 : 0),
      b = Math.max(pad, ly + h + 1),
      right = Math.max(pad, lx + w / 2, badge ? 32 : 0);
    return {
      x,
      y,
      lx,
      ly,
      side,
      box: rect(x + l, y + t, x + right, y + b),
      tag: rect(x + lx - w / 2, y + ly - 1, x + lx + w / 2, y + ly + h),
    };
  }
  function vacant(v, placed, w, h, except = null) {
    const p = v.box;
    if (p.l < 7 || p.t < 6 || p.r > w - 7 || p.b > h - 6) return false;
    for (let n of placed) if (n !== except && meet(p, n.box, 9)) return false;
    return true;
  }
  function angular(a, b, c) {
    const x = b.x - a.x,
      y = b.y - a.y,
      u = c.x - a.x,
      v = c.y - a.y;
    if (x * u + y * v < 0) return 1;
    return Math.abs(x * v - y * u) / (Math.sqrt((x * x + y * y) * (u * u + v * v)) || 1);
  }
  function family(visible, links, root) {
    const graph = new Map(visible.map((n) => [n, []]));
    for (const { a, b } of links) {
      graph.get(a).push(b);
      graph.get(b).push(a);
    }
    const groups = [],
      marked = new Set([root]);
    for (const x of graph.get(root)) {
      if (marked.has(x)) continue;
      const all = new Set([x]);
      for (const a of all) {
        marked.add(a);
        for (const b of graph.get(a)) if (b !== root) all.add(b);
      }
      const hubs = [...all].filter((n) => graph.get(n).includes(root));
      const joins = [...all].filter((n) => !hubs.includes(n) && graph.get(n).length > 1);
      const outer = [...all].filter((n) => !hubs.includes(n) && !joins.includes(n));
      const weight = Math.pow(all.size, 0.84);
      // Adjacent services with shared equipment should be neighbours on the orbit.
      const order = [];
      const affinity = (a, b) => graph.get(a).reduce((v, o) => v + (o !== root && graph.get(b).includes(o) ? 1 : 0), 0);
      while (hubs.length) {
        hubs.sort((a, b) => {
          if (!order.length) return hubs.reduce((s, y) => s + affinity(a, y) - affinity(b, y), 0);
          const last = order.at(-1);
          return affinity(last, b) - affinity(last, a);
        });
        order.push(hubs.shift());
      }
      // Prefer a circular order in which the endpoints of each multi-service module are consecutive.
      if (order.length > 2 && order.length < 9) {
        const score = (seq) => {
          const pairs = joins.map((j) =>
            graph
              .get(j)
              .map((p) => seq.indexOf(p))
              .sort((a, b) => a - b),
          );
          let sum = 0;
          for (let p of pairs)
            for (let q of pairs)
              if (p.length === 2 && q.length === 2 && p[0] < q[0] && q[0] < p[1] && p[1] < q[1]) sum += 1000;
          for (let p of pairs) sum += p.at(-1) - p[0] + 1 - p.length;
          return sum;
        };
        let q = score(order);
        for (let loop = 0; loop < 6 && q; loop++)
          for (let i = 0; i < order.length; i++)
            for (let j = i + 1; j < order.length; j++) {
              const x = order.slice();
              x.splice(i, j - i + 1, ...order.slice(i, j + 1).reverse());
              let r = score(x);
              if (r < q) {
                q = r;
                order.splice(0, x.length, ...x);
              }
            }
      }
      groups.push({ all: [...all], hubs: order, joins, outer, weight });
    }
    return { graph, groups };
  }
  function seed(g, root, W, H, tryNo) {
    const { graph, groups } = g;
    const weights = groups.reduce((s, c) => s + c.weight, 0) || 1;
    const tech = groups.filter((c) => c.hubs[0].family === "技术").reduce((s, c) => s + c.weight, 0);
    let start = PI * 1.04 - (PI * tech) / weights + (tryNo ? tryNo * 2.3999632 : 0);
    const order = [root],
      sx = W * 0.5,
      sy = H * 0.5;
    function set(n, theta, dist) {
      n.angle = theta;
      n.ideal = point(sx + Math.cos(theta) * (sx - 58) * dist, sy + Math.sin(theta) * (sy - 37) * dist);
    }
    root.ideal = point(sx, sy);
    const units = [...groups].sort(
      (a, b) =>
        (({ 技术: 0, 标准: 1, 管理: 2 })[a.hubs[0].family] || 0) - ({ 技术: 0, 标准: 1, 管理: 2 }[b.hubs[0].family] || 0),
    );
    let idx = 0;
    for (const c of units) {
      if (tryNo && tryNo % 3 === 1) c.hubs.reverse();

      let span = (tau * c.weight) / weights,
        mean = start + span / 2;
      const { hubs, joins, outer } = c;
      const pos = (k, size) => start + (span * (k + 0.5)) / size;
      hubs.forEach((n, i) => {
        const leaf = graph.get(n).length === 1;
        const angle = pos(i, hubs.length);
        const oversized = joins.length && span > PI * 1.12;
        set(
          n,
          oversized ? mean + ((angle - mean) * PI * 1.12) / span : angle,
          leaf
            ? 0.79 + 0.13 * Math.cos(++idx * 2.4)
            : hubs.length === 1 && outer.length >= 4
              ? 0.52
              : 0.54 + 0.055 * (i % 2),
        );
      });
      for (const n of joins) {
        let near = graph.get(n).filter((x) => hubs.includes(x));
        let theta = near.length ? near.reduce((s, m) => s + m.angle, 0) / near.length : mean;
        set(n, theta, 0.88);
      }
      if (joins.length && hubs.length >= 2 && hubs.length < 10 && tryNo % 4 !== 3) {
        // Space service endpoints along a local tangent. Shared objects go behind
        // neighbouring hubs, in increasing order of how many spokes they join.
        let arc = Math.min(span, PI * 1.06);
        const axis = point(Math.cos(mean), Math.sin(mean));

        const interval = Math.min(0.87, arc / hubs.length);
        const pitch = Math.min(0.62, 2 * Math.sin(interval * 0.5) * 0.71);
        const startDist = joins.length >= 4 ? 0.34 : 0.48;
        hubs.forEach((o, k) => {
          const t = (k - (hubs.length - 1) * 0.5) * pitch;
          o.ideal = point(
            sx + (sx - 57) * (axis.x * startDist - axis.y * t),
            sy + (sy - 37) * (axis.y * startDist + axis.x * t),
          );
          o.angle = Math.atan2(o.ideal.y - sy, o.ideal.x - sx);
        });
        const ranked = joins.slice().sort((a, b) => graph.get(a).length - graph.get(b).length);
        let hw = 0;
        for (const o of ranked) {
          const near = graph.get(o).filter((z) => hubs.includes(z));
          const prior = ranked.slice(0, hw++).filter((z) => near.filter((a) => graph.get(z).includes(a)).length >= 2);
          if (!near.length) continue;
          const k = near.reduce((v, q) => v + hubs.indexOf(q), 0) / near.length;
          const t = (k - (hubs.length - 1) * 0.5) * pitch;
          let d =
            startDist +
            (1 - startDist) *
              ((prior.length + 0.28) / Math.max(1, ranked.filter((z) => graph.get(z).some((a) => near.includes(a))).length));
          if (near.length > 2) d = 0.94;
          o.ideal = point(sx + (sx - 57) * (axis.x * d - axis.y * t), sy + (sy - 37) * (axis.y * d + axis.x * t));
        }
      }
      const leaves = [...outer].sort((a, b) => graph.get(a)[0].angle - graph.get(b)[0].angle);
      leaves.forEach((n, i) => set(n, pos(i, leaves.length), 0.94));
      start += span;
    }
    for (const c of [...groups].sort((a, b) => b.joins.length - a.joins.length || b.weight - a.weight)) {
      order.push(...c.hubs);
      order.push(...[...c.joins].sort((a, b) => graph.get(a).length - graph.get(b).length));
      if (!c.joins.length && tryNo % 2 === 0) order.push(...c.outer);
    }
    for (const c of groups) for (const n of c.outer) if (!order.includes(n)) order.push(n);
    return order;
  }
  function reserves(g, root, W, H, step) {
    const { graph, groups } = g;
    const cores = groups.filter((c) => c.joins.length).sort((a, b) => b.joins.length - a.joins.length);
    const c = cores[0];
    if (!c) return;
    const { hubs, joins } = c;
    const n = hubs.length,
      m = joins.length,
      sx = W / 2,
      sy = H / 2;
    const widest = Math.max(...joins.map((n) => graph.get(n).length));
    const side = step % 2 ? 1 : -1;
    const polar = (x, y) => point(sx + (0.5 * W - 74) * x, sy + (0.5 * H - 50) * y);
    const count = (a, b) => joins.filter((o) => graph.get(o).includes(a) && graph.get(o).includes(b));
    const cycle =
      n > 2 &&
      joins.filter((o) => graph.get(o).length === 2).length >= n &&
      hubs.every((a) => hubs.filter((b) => b !== a && count(a, b).length).length >= 2);
    const disk = step % 6 === 4 || step % 6 === 5;
    const orientation = step % 4 < 2;
    if (disk) {
      // Cycles occupy a ring around their common parent. Parallel two-hop paths
      // fan to either side of each chord. This also resolves the closing chord.
      const seq = hubs.slice();
      const shift = step * 0.49;
      for (let i = 0; i < n; i++) {
        const a = (tau * i) / n + shift;
        seq[i].ideal = polar(Math.cos(a) * 0.82, Math.sin(a) * 0.82);
      }
      for (const j of joins) {
        const near = graph.get(j);
        const a = near[0].ideal,
          b = near[1].ideal;
        const between = count(near[0], near[1]);
        const f = (between.indexOf(j) + 0.5) / between.length;
        let dx = (a.x + b.x) * 0.5 - sx,
          dy = (a.y + b.y) * 0.5 - sy;
        let t = 1.75 * f + 0.5;
        j.ideal = point(sx + dx * t, sy + dy * t);
      }
      return;
    }
    const across = widest >= 4 || n >= 4 ? orientation : !orientation;
    const grid = (i, d) => (across ? polar(i, side * d) : polar(side * d, i));
    const pos = (k) => ((k - (n - 1) / 2) * 1.76) / Math.max(1, n - 1);
    const line = m > 3 ? 0.3 : 0.49;
    for (const [i, a] of hubs.entries()) a.ideal = grid(pos(i), line);
    for (const j of joins) {
      const near = graph.get(j),
        ids = near.map((o) => hubs.indexOf(o));
      let mid = ids.reduce((s, v) => s + v, 0) / ids.length;
      const parallel = count(near[0], near[1]).filter((k) => graph.get(k).length === near.length);
      const r = (parallel.indexOf(j) + 0.35) / parallel.length;
      let q = near.length > 2 || Math.max(...ids) - Math.min(...ids) > 1 ? 0.98 : line + 0.018;
      if (parallel.length > 1) q = cycle ? line - 0.26 + r * 0.64 : 0.14 + r * 0.95;
      j.ideal = grid(pos(mid), q);
    }
  }

  function pack(v, links, root, W, H, g, attempt, held, hard = false) {
    const done = [],
      segs = [],
      known = new Set();
    const order = seed(g, root, W, H, attempt);
    const mid = point(W / 2, H / 2);
    if (attempt >= 100) reserves(g, root, W, H, attempt - 100);
    let penalty = 0;
    for (const n of order) {
      const near = g.graph.get(n).filter((m) => known.has(m));
      let anchor = n.ideal;
      if (root.kind === "standard" && n !== root) {
        const f = attempt === 1 ? 0.2 : attempt === 2 ? 0.55 : 0;
        const r =
          (f / Math.max(0.01, Math.abs(Math.sin(n.angle)), Math.abs(Math.cos(n.angle))) + 1 - f) *
          (done.length % 2 ? 0.93 : 0.64);
        anchor = point(mid.x + (mid.x - 42) * r * Math.cos(n.angle), mid.y + (mid.y - 34) * r * Math.sin(n.angle));
      }
      if (near.length === 1 && near[0] !== root && attempt >= 100 && g.graph.get(n).length === 1) {
        const a = near[0],
          seek = len(a, anchor) || 1;
        anchor = mix(a, anchor, Math.min(120 / seek, 1));
      }
      if (near.length === 1 && near[0] === root && attempt >= 100 && g.graph.get(n).length === 1)
        anchor = mix(mid, anchor, 0.69);
      if (attempt < 100 && attempt % 4 === 3 && near.length > 1 && n.kind !== "service") {
        const mean = point(near.reduce((s, q) => s + q.x, 0) / near.length, near.reduce((s, q) => s + q.y, 0) / near.length);
        if (near.length === 2) {
          const [a, b] = near,
            dx = b.x - a.x,
            dy = b.y - a.y,
            l = Math.hypot(dx, dy) || 1;
          const normal = point(-dy / l, dx / l);
          let sign = normal.x * (mean.x - mid.x) + normal.y * (mean.y - mid.y) > 0 ? 1 : -1;
          const prior = done.filter((q) => q !== root && g.graph.get(q).includes(a) && g.graph.get(q).includes(b)).length;
          const depth = (prior === 0 ? 0 : prior % 2 ? 1 : -1) * Math.ceil(prior / 2) * 76;
          anchor = point(mean.x + normal.x * depth * sign, mean.y + normal.y * depth * sign);
        }
      }
      let best = Infinity,
        opt = null,
        cost = 0;
      // A framework can have many controls. Most proposed label positions are
      // occupied. Reject them before allocating translated boxes and text tags.
      const footprints = root.kind === "standard" ? [0, 1, 2, 3].map((side) => pose(n, 0, 0, side).box) : null;
      function evaluate(x, y, side, base) {
        if (base >= best) return;
        if (footprints) {
          const shape = footprints[side];
          const left = x + shape.l,
            right = x + shape.r,
            top = y + shape.t,
            bottom = y + shape.b;
          if (left < 6 || top < 6 || right > W - 6 || bottom > H - 6) return;
          if (left < mid.x && bottom > mid.y - 4 && top < mid.y + 4) return;
          for (let d of done) {
            const p = d.box;
            if (left < p.r + 2 && right + 2 > p.l && top < p.b + 2 && bottom + 2 > p.t) return;
          }
        }
        let p = pose(n, x, y, side);
        if (!footprints && !vacant(p, done, W, H)) return;
        let score = base,
          viol = 0;
        for (const l of segs) {
          if (pierces(l.a, l.b, p.box, 2)) {
            if (hard) return;
            score += 1100;
            viol += 1100;
            if (score >= best) return;
          }
        }
        for (const a of near) {
          const dist = len(a, p);
          score += dist * 0.062;
          if (pierces(a, p, p.tag, 1)) score += 30;
          if (a !== root && pierces(a, p, a.tag, 1)) score += 18;
          if (score >= best) return;
          if (!hard || !footprints)
            for (const q of done)
              if (q !== a && pierces(a, p, q.box, 2)) {
                if (hard) return;
                score += 1100;
                viol += 1100;
                if (score >= best) return;
              }
          for (const { a: b, b: c } of segs) {
            if (b === a || c === a) {
              const du = angular(a, b === a ? c : b, p);
              if (du < 0.055) score += 180 * (1 - du / 0.055);
              else if (du < 0.12) score += 8;
            } else if (intersects(a, p, b, c)) {
              if (hard) return;
              score += 800;
              viol += 800;
            }
            if (score >= best) return;
          }
        }
        if (score < best) {
          opt = p;
          best = score;
          cost = viol;
        }
      }
      if (n === root) opt = pose(n, mid.x, mid.y, 0);
      else {
        const angle = n.angle || 0;
        const next = (x, y, base) => {
          // All control spokes have the same origin. A blocked spoke is invalid
          // for every orientation of its label, so check it only once per candidate.
          if (hard && footprints) {
            const candidate = { x, y };
            for (let q of done) if (q !== root && pierces(root, candidate, q.box, 2)) return;
          }
          const top = y < mid.y;
          const breadth = top ? [1, 0] : [0, 1];
          if (n.kind === "standard") breadth.reverse();
          if (n.kind !== "standard") breadth.push(x < mid.x ? 2 : 3, x < mid.x ? 3 : 2);
          for (let i = 0; i < breadth.length; i++) evaluate(x, y, breadth[i], base + [0, 8, 14, 23][i]);
        };
        const preferred = held?.get(n.key);
        if (preferred) next(preferred.x * W, preferred.y * H, -350);
        next(anchor.x, anchor.y, 0);
        // Search close to the target first. The different step angles prevent a grid pattern.
        for (let radius = 12; radius < Math.hypot(W, H) && radius < best; radius += 13) {
          const samples = Math.max(8, Math.ceil(radius * 0.26));
          for (let j = 0; j < samples; j++) {
            let phi = angle + (j * tau) / samples + radius * 0.011;
            const x = anchor.x + radius * Math.cos(phi),
              y = anchor.y + 0.76 * radius * Math.sin(phi);
            if (x > 14 && x < W - 14 && y > 14 && y < H - 14) next(x, y, radius);
          }
          if ((opt || hard) && radius > Math.min(560, W * 0.55)) break;
        }
      }
      if (!opt) return null;
      Object.assign(n, opt);
      penalty += cost;
      for (let a of near) segs.push({ a, b: n });
      done.push(n);
      known.add(n);
    }
    return penalty;
  }
  // Route through actual free space. Every other node is a closed obstacle, including
  // its label and the count badge. A crossing can be penalized, a collision cannot.
  function solve(e, placed, segments, W, H, strict = false, large = false, avoid = []) {
    const a = e.a,
      b = e.b,
      obs = placed.filter((n) => n !== a && n !== b).map((n) => n.box).concat(avoid);
    const clear = (p, q) => {
      const x = p.x, y = p.y, u = q.x, v = q.y;
      for (const o of obs) if (segmentHitsBox(x, y, u, v, o, 1.8)) return false;
      return true;
    };
    const lines = segments.map(({ a, b }) => ({ x: a.x, y: a.y, dx: b.x - a.x, dy: b.y - a.y }));
    const charge = (p, q, budget = Infinity) => {
      const x = p.x, y = p.y, dx = q.x - x, dy = q.y - y;
      let c = 0;
      for (const s of lines) if (crossing(dx, dy, s.dx, s.dy, s.x - x, s.y - y) && ++c >= budget) break;
      return c;
    };
    const direct = clear(a, b),
      price = strict ? 170 : 40;
    if (direct && !charge(a, b)) return [a, b];
    let best = direct ? [a, b] : null,
      limit = direct ? len(a, b) + charge(a, b) * price : Infinity;
    const chord = len(a, b) || 1,
      dx = (b.x - a.x) / chord,
      dy = (b.y - a.y) / chord;
    // A shallow two-leg arc costs less than going around a rectangular obstacle.
    for (let height of [9, 20, 35, 55, 80, 115, 160]) {
      if (2 * height > limit) break;
      for (let t of [0.5, 0.27, 0.73])
        for (let side of [1, -1]) {
          const p = mix(a, b, t);
          p.x -= side * dy * height;
          p.y += side * dx * height;
          if (p.x < 3 || p.y < 3 || p.x > W - 3 || p.y > H - 3 || !clear(a, p) || !clear(p, b)) continue;
          const cost = len(a, p) + len(p, b) + price * (charge(a, p) + charge(p, b)) + 10;
          if (cost < limit) {
            best = [a, p, b];
            limit = cost;
          }
        }
      if (limit < chord + 55) return best;
    }
    if (best && !strict && (large || (direct && limit < chord + 350))) return best;
    // Visibility graph over padded corners; A* with deterministic tie-breaking.
    const candidates = [a, b],
      gap = 2.3 + ((placed.indexOf(a) * 223 + placed.indexOf(b) * 109) % 251) / 142;
    for (const o of obs) {
      for (let x of [o.l - gap, o.r + gap])
        for (let y of [o.t - gap, o.b + gap]) {
          const p = point(x, y);
          if (len(a, p) + len(p, b) < limit) candidates.push(p);
        }
    }
    const dist = candidates.map(() => Infinity),
      cost = candidates.map(() => Infinity),
      prev = [],
      seen = [];
    // Cache the exact A* lower bound. Beyond the normal network size, keep
    // obstacle avoidance mandatory but stop optimising distant edge crossings.
    const tail = candidates.map((p) => len(p, b));
    dist[0] = 0;
    cost[0] = chord;
    for (;;) {
      let k = -1,
        least = limit;
      for (let i = 0; i < candidates.length; i++)
        if (!seen[i] && cost[i] < least) {
          k = i;
          least = cost[i];
        }
      if (k < 0) return best;
      if (k === 1) {
        let path = [];
        for (let i = 1; i != null; i = prev[i]) path.unshift(candidates[i]);
        return path;
      }
      seen[k] = true;
      const p = candidates[k];
      for (let i = 1; i < candidates.length; i++)
        if (!seen[i]) {
          const q = candidates[i],
            c = dist[k] + len(p, q) + (i === 1 ? 0 : 10);
          if (c >= dist[i] || c + tail[i] >= limit || !clear(p, q)) continue;
          const d = large ? c : c + charge(p, q, (dist[i] - c) / price) * price;
          if (d < dist[i]) {
            dist[i] = d;
            cost[i] = d + tail[i];
            prev[i] = k;
          }
        }
    }
  }
  function cut(links) {
    let crossed = new Set(),
      pairs = 0;
    for (let i = 0; i < links.length; i++)
      for (let j = 0; j < i; j++) {
        const a = links[i].path,
          b = links[j].path;
        for (let u = 1; u < a.length; u++)
          for (let v = 1; v < b.length; v++) {
            if (intersects(a[u - 1], a[u], b[v - 1], b[v])) {
              pairs++;
              crossed.add(links[i]);
              crossed.add(links[j]);
            }
          }
      }
    return { pairs, crossed };
  }
  function fragments(e) {
    return e.path.slice(1).map((p, i) => ({ a: e.path[i], b: p, edge: e }));
  }
  function route(links, visible, w, h, strict = false) {
    const drawn = [];
    const sorted = [...links].sort((a, b) => len(a.a, a.b) - len(b.a, b.b));
    for (let e of sorted) {
      e.path = solve(e, visible, drawn, w, h, strict, !strict && links.length > 128);
      if (!e.path) throw Error("Unroutable relationship");
      drawn.push(...fragments(e));
    }
    let c = cut(links);
    if (c.pairs && c.pairs < 16) {
      for (let e of c.crossed) {
        const other = links.filter((o) => o !== e).flatMap(fragments);
        let old = e.path;
        e.path = solve(e, visible, other, w, h, true) || old;
        let d = cut(links);
        if (d.pairs >= c.pairs) e.path = old;
        else c = d;
      }
    }
    return c.pairs;
  }
  // A repeated connection can be resolved by moving just one vertex within the
  // available space while leaving the whole of the unaffected network in place.
  function moveClear(n, want, nodes, links, w, h, limit = Infinity, manual = false) {
    const incident = links.filter((e) => e.a === n || e.b === n);
    const fixed = links.filter((e) => e.a !== n && e.b !== n);
    const lines = fixed.flatMap(fragments);
    const neighbors = incident.map((e) => (e.a === n ? e.b : e.a));
    const current = cut(links).pairs;
    const floor = cut(fixed).pairs;
    if (!manual && floor >= current) return false;
    let best = Infinity,
      winner = null;
    const evaluate = (x, y, s, c) => {
      if (c >= best) return;
      const p = pose(n, x, y, s);
      if (!vacant(p, nodes, w, h, n)) return;
      for (let l of lines) if (pierces(l.a, l.b, p.box, 2)) return;
      let misses = 0;
      for (let a of neighbors) {
        for (let z of nodes) if (z !== a && z !== n && pierces(a, p, z.box, 2)) return;
        for (let l of lines) if (intersects(a, p, l.a, l.b) && ++misses + floor >= (manual ? current + 1 : current)) return;
        if (neighbors.some((o) => o !== a && angular(p, a, o) < 0.01)) return;
        c += len(a, p) * 0.03;
      }
      c += misses * 10000;
      if (c < best) {
        best = c;
        winner = p;
      }
    };
    const seek = (x, y, cost) => {
      for (const s of n.kind === "standard" ? [0, 1] : [n.side, 0, 1, 2, 3])
        evaluate(x, y, s, cost + (s === n.side ? 0 : 5));
    };
    seek(want.x, want.y, 0);
    if (!manual && neighbors.length > 1) {
      let mean = point(
        neighbors.reduce((s, q) => s + q.x, 0) / neighbors.length,
        neighbors.reduce((s, q) => s + q.y, 0) / neighbors.length,
      );
      seek(mean.x, mean.y, len(want, mean));
    }
    const step = manual ? 8 : 15;
    for (let r = step; r < Math.min(limit, Math.hypot(w, h), best); r += step) {
      const count = Math.ceil((5.8 * r) / step);
      for (let k = 0; k < count; k++) {
        const phi = (k * tau) / count + 0.013 * r;
        let x = want.x + r * Math.cos(phi),
          y = want.y + r * Math.sin(phi);
        if (x > 12 && x < w - 12 && y > 12 && y < h - 12) seek(x, y, r);
      }
    }
    if (!winner) return false;
    Object.assign(n, winner);
    for (let e of incident) e.path = [e.a, e.b];
    return true;
  }
  function untangle(nodes, links, root, w, h) {
    for (let cycle = 0; cycle < 12; cycle++) {
      const c = cut(links);
      if (!c.pairs || c.pairs > 12) break;
      const degree = new Map(nodes.map((n) => [n, links.filter((e) => e.a === n || e.b === n).length]));
      const affected = [...new Set([...c.crossed].flatMap((e) => [e.a, e.b]))].filter((n) => n !== root);
      affected.sort((a, b) => degree.get(a) - degree.get(b));
      if (!affected.some((n) => moveClear(n, n, nodes, links, w, h))) break;
    }
    return cut(links).pairs;
  }

  function save(nodes, edges) {
    return {
      p: nodes.map((n) => ({ x: n.x, y: n.y, box: n.box, side: n.side, tag: n.tag, lx: n.lx, ly: n.ly })),
      links: edges.map((e) => e.path.slice(1, -1)),
    };
  }
  function load(nodes, edges, state) {
    nodes.forEach((n, i) => Object.assign(n, state.p[i]));
    edges.forEach((e, i) => (e.path = [e.a, ...state.links[i], e.b]));
  }
  // The largest measured default graph is 60 nodes / 119 edges. For larger
  // graphs use one placement pass, still checking every label and route.
  const withinBudget = (nodes, edges) => nodes.length <= 60 && edges.length <= 120;
  function scatter(nodes, edges, root, W, H, graph, phase) {
    const body = nodes.filter((n) => n !== root);
    const cx = W * 0.5,
      cy = H * 0.5;
    const index = new Map(nodes.map((n, i) => [n, i]));
    const x = new Float64Array(nodes.length),
      y = x.slice(),
      dx = x.slice(),
      dy = x.slice();
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const t = n.angle || 0;
      x[i] = i ? cx + Math.cos(t + phase * 0.35) * cx * 0.72 : cx;
      y[i] = i ? cy + Math.sin(t + phase * 0.35) * cy * 0.72 : cy;
    }
    const pairs = edges.map((e) => [index.get(e.a), index.get(e.b)]);
    for (let pass = 0; pass < 124; pass++) {
      dx.fill(0);
      dy.fill(0);
      const cool = 1 - pass / 135;
      for (let i = 0; i < nodes.length; i++)
        for (let j = 0; j < i; j++) {
          let a = (x[i] - x[j]) * 0.72,
            b = y[i] - y[j];
          if (Math.abs(a) + Math.abs(b) < 0.1) {
            a = Math.sin(j * 2.4);
            b = Math.cos(i * 1.1);
          }
          const r = Math.max(1, Math.hypot(a, b)),
            k = Math.min(0.64, 72000 / (r * r * r));
          dx[i] += a * k;
          dy[i] += b * k;
          dx[j] -= a * k;
          dy[j] -= b * k;
        }
      for (const [i, j] of pairs) {
        const a = x[i] - x[j],
          b = y[i] - y[j],
          r = Math.max(1, Math.hypot(a * 0.7, b)),
          k = ((r - (i ? 70 : 99)) * 0.13) / r;
        dx[i] -= a * k;
        dy[i] -= b * k;
        dx[j] += a * k;
        dy[j] += b * k;
      }
      for (let i = 1; i < nodes.length; i++) {
        dx[i] += (cx - x[i]) * 0.014;
        dy[i] += (cy - y[i]) * 0.035;
        x[i] = clip(x[i] + clip(dx[i], -24, 24) * cool, 72, W - 72);
        y[i] = clip(y[i] + clip(dy[i], -24, 24) * cool, 49, H - 49);
      }
    }
    const order = body.sort((a, b) => graph.get(b).length - graph.get(a).length);
    const refinable = withinBudget(nodes, edges);
    nodes.forEach((n, i) => Object.assign(n, point(x[i], y[i])));
    const refine = (packed) => {
      if (refinable) components.CapabilityNetworkPlacement.refine(order, nodes, edges, graph, W, H, api, packed);
    };
    refine(false);
    const placed = [root];
    Object.assign(root, pose(root, cx, cy, 0));
    for (let n of order) {
      let found = false;
      seek: for (let radius = 0; radius < Math.max(W, H); radius += 9) {
        const num = 1 + Math.ceil(radius * 0.47);
        for (let k = 0; k < num; k++) {
          const theta = (k * tau) / num + radius;
          const a = n.x + radius * Math.cos(theta),
            b = n.y + radius * 0.68 * Math.sin(theta);
          for (let side of n.kind === "standard" ? [0, 1] : [b < cy ? 1 : 0, b < cy ? 0 : 1, 2, 3]) {
            const p = pose(n, a, b, side);
            if (!vacant(p, placed, W, H)) continue;
            Object.assign(n, p);
            placed.push(n);
            found = true;
            break seek;
          }
        }
      }
      if (!found) return null;
    }
    refine(true);
    return 0;
  }

  function layout(nodes, edges, root, width, height, held = new Map()) {
    const area = nodes.reduce((s, n) => s + (n.tw + 18) * (n.th + 2 * n.r + 24), 0);

    let g = family(nodes, edges, root);
    const density = edges.length - nodes.length + 1;
    const feasible = !components.CapabilityNetworkPlacement.dense(g, root, density);
    // In crowded panes reserve less blank routing space before reducing the displayed type.
    const allowance = density >= 14 && area > width * height ? 1.55 : 1.72;
    const scale = Math.max(1, Math.sqrt((area * allowance) / (width * height)), 520 / width);
    let w = Math.round(width * scale),
      h = Math.round(height * scale);
    if (!feasible) {
      // Sort copies only. Input order can vary across identical projections.
      const compare = (a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
      nodes = [root, ...nodes.filter((n) => n !== root).sort(compare)];
      edges = [...edges].sort((a, b) => compare(a.a, b.a) || compare(a.b, b.b));
      g = family(nodes, edges, root);
      seed(g, root, w, h, 0);
      let score = Infinity,
        win = null;
      for (let stage = 0; stage < (withinBudget(nodes, edges) ? 2 : 1); stage++) {
        if (scatter(nodes, edges, root, w, h, g.graph, stage) == null) continue;
        const c = route(edges, nodes, w, h, false);
        if (c < score) {
          score = c;
          win = save(nodes, edges);
        }
      }
      if (win) {
        load(nodes, edges, win);
        if (withinBudget(nodes, edges)) components.CapabilityNetworkPlacement.tidy(nodes, edges, w, h, api);
        return { w, h, scale: 1 };
      }
    }
    if (feasible && !held.size) {
      for (let t = 0; t < (density ? 14 : 5); t++) {
        if (pack(nodes, edges, root, w, h, g, t, held, true) === 0) {
          for (let e of edges) e.path = [e.a, e.b];
          return { w, h, scale: 1 };
        }
      }
    }
    let found = null,
      score = Infinity,
      growth = 0;
    for (let trial = 0; trial < (!feasible ? 1 : density > 0 ? 4 : 3); trial++) {
      let value = pack(nodes, edges, root, w, h, g, feasible ? trial : 3 + 4 * trial, held);
      if (value == null) {
        if (!found) {
          if (++growth > 12) throw Error("Unable to place this network");
          w = Math.ceil(w * 1.1);
          h = Math.ceil(h * 1.1);
          trial--;
        }
        continue;
      }
      let crosses = route(edges, nodes, w, h, density <= 8);
      if (crosses && feasible) crosses = untangle(nodes, edges, root, w, h);
      let q = crosses * 100000 + value + edges.reduce((v, e) => v + e.path.length * 6, 0);
      if (q < score) {
        score = q;
        found = save(nodes, edges);
      }
      if (!crosses || held.size) break;
    }
    load(nodes, edges, found);
    if (score >= 100000 && feasible && !held.size) {
      for (let factor of [1, 1.15, 1.32, 1.5, 1.75, 2.1, 2.5, 2.85, 3.2, 3.65]) {
        const width = Math.round(w * factor),
          height = Math.round(h * factor);
        for (let t = 0; t < 16; t++) {
          if (pack(nodes, edges, root, width, height, g, t < 12 ? t + 100 : t - 12, held, true) === 0) {
            for (let e of edges) e.path = [e.a, e.b];
            return { w: width, h: height, scale: 1 };
          }
        }
      }
      load(nodes, edges, found);
    }
    return { w, h, scale: 1 };
  }
  // Contract empty space without reducing typography. Try separate axes and
  // preserve incidence, the order of the segments, and all padded footprints.
  function compact(nodes, edges, plane, W, H) {
    const { w, h } = plane;
    if (w <= W + 1 && h <= H + 1) return plane;
    const all0 = save(nodes, edges);
    let best = sq(w / W) + sq(h / H),
      fit = { w, h },
      result = all0;
    const shift = (v, ox, oy, sx, sy) => ({ x: v.x * sx + ox, y: v.y * sy + oy });
    const ox = nodes[0].x,
      oy = nodes[0].y;
    for (let theta of [0, Math.PI / 2]) {
      let cs = Math.cos(theta),
        sn = Math.sin(theta);
      const rot = (v) => point((v.x - ox) * cs - (v.y - oy) * sn, (v.x - ox) * sn + (v.y - oy) * cs);
      const z = all0.p.map(rot);
      const prev = all0.links.map((v) => v.map(rot));
      for (let t = 0; t <= 9; t++) {
        const tx = Math.min(1, (W - 70) / Math.max(1, (theta ? h : w) - 70));
        const ty = Math.min(1, (H - 60) / Math.max(1, (theta ? w : h) - 60));
        const sx = tx + ((1 - tx) * t) / 9,
          sy = ty + ((1 - ty) * t) / 9;
        const v = z.map((p, i) => pose(nodes[i], p.x * sx, p.y * sy, all0.p[i].side));
        if (v.some((n, i) => v.some((m, j) => i < j && meet(n.box, m.box, 8)))) continue;
        const lowX = Math.min(...v.map((p) => p.box.l)),
          highX = Math.max(...v.map((p) => p.box.r)),
          lowY = Math.min(...v.map((p) => p.box.t)),
          highY = Math.max(...v.map((p) => p.box.b));
        const x = Math.max(W, highX - lowX + 25),
          y = Math.max(H, highY - lowY + 25);
        const score = sq(x / W) + sq(y / H);
        if (score >= best) continue;
        const dx = (x - lowX - highX) * 0.5,
          dy = (y - lowY - highY) * 0.5;
        nodes.forEach((n, i) => Object.assign(n, pose(n, v[i].x + dx, v[i].y + dy, v[i].side)));
        edges.forEach((e, i) => (e.path = [e.a, ...prev[i].map((p) => shift(p, dx, dy, sx, sy)), e.b]));
        if (
          edges.some((e) =>
            fragments(e).some(
              (a) =>
                a.a.x < 2 ||
                a.a.x > x - 2 ||
                a.a.y < 2 ||
                a.a.y > y - 2 ||
                nodes.some((n) => n !== e.a && n !== e.b && pierces(a.a, a.b, n.box, 1.65)),
            ),
          )
        )
          continue;
        best = score;
        result = save(nodes, edges);
        fit = { w: x, h: y };
      }
    }
    load(nodes, edges, result);
    return { ...fit, scale: 1 };
  }
  function plan(nodes, links, root, w, h) {
    if (!nodes.length || !root || w <= 0 || h <= 0) throw Error("No visible network surface");
    let g = layout(nodes, links, root, w, h);
    if (g.w > w || g.h > h) g = compact(nodes, links, g, w, h);
    return withinBudget(nodes, links) ? components.CapabilityNetworkPlacement.tighten(nodes, links, g, w, h, api) : g;
  }

  Object.assign(api, {
    plan, layout, pack, family, moveClear, save, load,
    pose, vacant, meet, pierces, intersects, crossing, segmentHitsBox, len,
    solve, route, cut, fragments,
  });
  components.CapabilityNetworkLayout = api;
})();
