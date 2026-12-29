// Dense bipartite components need space for shared targets between service nodes.
// Only provisional coordinates change here. Layout owns collision checks and final routing.
(() => {
  "use strict";
  const components = (window.sapdComponents = window.sapdComponents || {});

  function dense({ groups, graph }, root, cycles) {
    if (cycles >= 14) return true;
    // The root and two shared targets can each reach the same three services.
    // A fourth service can play the same role via three separate two-hop paths.
    const near = (node) => graph.get(node);
    const linked = (a, b) => near(a).some((m) => m !== root && near(m).length === 2 && near(m).includes(b));
    return groups.some(({ joins, hubs }) => joins.some((n) => {
      const endpoints = near(n);
      if (endpoints.length < 3) return false;
      return joins.some((m) => m !== n && endpoints.filter((a) => near(m).includes(a)).length >= 3)
        || hubs.some((h) => !endpoints.includes(h) && endpoints.filter((a) => linked(a, h)).length >= 3);
    }));
  }

  // Sample around both the current position and the neighbours' centre. Before
  // packing, use an approximate footprint so a crowded hub can still change sides.
  // After packing, every proposed move must clear the actual label, icon and badge.
  function refine(order, nodes, edges, graph, w, h, geometry, packed) {
    const { crossing, segmentHitsBox, pose, vacant } = geometry;
    const ranges = packed ? [420, 170, 55] : [350, 250, 170, 100, 45];
    const count = packed ? 48 : 50;
    for (const range of ranges) for (const node of order) {
      const near = graph.get(node);
      // Freeze the other endpoints once per move, shared by all candidate positions.
      const fixed = edges.filter(({ a, b }) => a !== node && b !== node).map(({ a, b }) =>
        ({ x: a.x, y: a.y, u: b.x, v: b.y, dx: b.x - a.x, dy: b.y - a.y }));
      const others = nodes.filter((n) => n !== node).map(({ x, y, box }) => ({ x, y, box }));
      const centre = {
        x: near.reduce((s, v) => s + v.x, 0) / near.length,
        y: near.reduce((s, v) => s + v.y, 0) / near.length,
      };
      let best = Infinity, winner;
      function evaluate(x, y, side) {
        const p = packed ? pose(node, x, y, side) : { x, y };
        let cost = 0;
        if (packed) {
          if (!vacant(p, others, w, h)) return;
          for (const e of fixed) if (segmentHitsBox(e.x, e.y, e.u, e.v, p.box, 2)) {
            cost += 58;
            if (cost >= best) return;
          }
        } else {
          if (x < 55 || x > w - 55 || y < 50 || y > h - 50) return;
          for (const other of others) {
            const dx = x - other.x, dy = y - other.y;
            const distance = dx * dx * 0.49 + dy * dy;
            if (distance < 4200) cost += 1000 * (1 - distance / 4200);
            if (cost >= best) return;
          }
        }
        for (const neighbor of near) {
          const u = neighbor.x, v = neighbor.y, dx = u - x, dy = v - y;
          cost += Math.hypot(dx, dy) * 0.12;
          if (cost >= best) return;
          if (packed) {
            if (segmentHitsBox(u, v, x, y, p.tag, 2)) cost += 14;
            if (segmentHitsBox(u, v, x, y, neighbor.tag, 2)) cost += 6;
            for (const other of others)
              if (other.box !== neighbor.box && segmentHitsBox(x, y, u, v, other.box, 2)) cost += 58;
            if (cost >= best) return;
          }
          for (const e of fixed) {
            if (!crossing(dx, dy, e.dx, e.dy, e.x - x, e.y - y)) continue;
            cost += packed ? 74 : 70;
            if (cost >= best) return;
          }
        }
        best = cost;
        winner = p;
      }
      evaluate(node.x, node.y, node.side);
      if (!packed) evaluate(centre.x, centre.y);
      const sides = !packed ? [0] : node.kind === "standard" ? [0, 1] : [0, 1, 2, 3];
      for (let i = 1; i <= count; i++) {
        const angle = i * 2.39996; // golden angle, avoiding radial columns of candidates
        const distance = range * Math.sqrt(i / count);
        const origin = !packed && i % 2 ? centre : node;
        const x = origin.x + distance * Math.cos(angle);
        const y = origin.y + distance * Math.sin(angle) * (packed ? 0.7 : 0.75);
        for (const side of sides) evaluate(x, y, side);
      }
      if (winner) Object.assign(node, winner);
    }
  }
  // The initial router sees only earlier edges. Recheck simple detours against
  // the complete drawing, preserving node positions and distinct link identities.
  function tidy(nodes, edges, w, h, geometry) {
    const { cut, fragments, intersects, len, solve } = geometry;
    const length = (segments) => segments.reduce((s, { a, b }) => s + len(a, b), 0);
    const crossings = (segments, other) => {
      const seen = new Set();
      for (const { a, b } of segments)
        for (const s of other) if (intersects(a, b, s.a, s.b)) seen.add(s.edge);
      return seen.size;
    };
    const current = new Map(edges.map((e) => [e, fragments(e)]));
    for (const edge of cut(edges).crossed) {
      const segments = current.get(edge);
      const lines = [], separate = [];
      for (const [e, parts] of current) {
        if (e === edge) continue;
        lines.push(...parts);
        if (e.a !== edge.a && e.b !== edge.a && e.a !== edge.b && e.b !== edge.b) separate.push(...parts);
      }
      const before = crossings(segments, separate);
      // Limit expensive rerouting to short detours on lightly crossed edges.
      if (!before || before > 6) continue;
      const labels = [edge.a.tag, edge.b.tag].filter(Boolean);
      const path = solve(edge, nodes, lines, w, h, true, false, labels);
      if (!path) continue;
      const candidate = fragments({ path });
      if (length(candidate) <= length(segments) * 1.3 + 20 && crossings(candidate, separate) < before
          && crossings(candidate, lines) < crossings(segments, lines)) {
        edge.path = path;
        current.set(edge, fragments(edge));
      }
    }
  }

  // A packing plane can contain unused routing margins. When the drawing fits
  // at its original centre, leave its exact position and type size untouched.
  function framing(nodes, edges, plane, w, h) {
    const x = plane.w / 2, y = plane.h / 2;
    const centre = { x, y, ww: w, hh: h };
    if (plane.w <= w && plane.h <= h) return centre;
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const { box } of nodes) {
      left = Math.min(left, box.l);
      top = Math.min(top, box.t);
      right = Math.max(right, box.r);
      bottom = Math.max(bottom, box.b);
    }
    for (const { path } of edges) for (const p of path) {
      left = Math.min(left, p.x);
      top = Math.min(top, p.y);
      right = Math.max(right, p.x);
      bottom = Math.max(bottom, p.y);
    }
    if (left >= x - w / 2 && right <= x + w / 2 && top >= y - h / 2 && bottom <= y + h / 2) return centre;
    return { x: (left + right) / 2, y: (top + bottom) / 2, ww: right - left + 8, hh: bottom - top + 8 };
  }

  // Compact an oversized planar drawing without shrinking individual labels.
  // Move overlapping boxes apart along their shallower axis, then push each
  // obstructed segment and the blocking label in opposite directions.
  function relax(points, segments, width, height) {
    for (let round = 0; round < 160; round++) {
      let error = 0;
      for (const [i, a] of points.entries()) {
        for (let j = 0; j < i; j++) {
          const b = points[j];
          const left = a.x + a.r - (b.x + b.l) + 7, right = b.x + b.r - (a.x + a.l) + 7;
          if (left <= 0 || right <= 0) continue;
          const up = a.y + a.b - (b.y + b.t) + 7, down = b.y + b.b - (a.y + a.t) + 7;
          const overlap = Math.min(left, right, up, down);
          if (overlap <= 0) continue;
          error = Math.max(error, overlap);
          const axis = overlap === left || overlap === right ? "x" : "y";
          const shift = overlap === left || overlap === up ? -overlap / 2 : overlap / 2;
          a[axis] += shift;
          b[axis] -= shift;
        }
      }
      for (const [a, b] of segments) {
        const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy) || 1;
        const x = -dy / length, y = dx / length;
        const l = Math.min(a.x, b.x) - 3, t = Math.min(a.y, b.y) - 3;
        const r = Math.max(a.x, b.x) + 3, bottom = Math.max(a.y, b.y) + 3;
        for (const p of points) {
          if (p === a || p === b || p.x + p.r < l || p.y + p.b < t || p.x + p.l > r || p.y + p.t > bottom) continue;
          const cx = p.x + (p.l + p.r) / 2 - a.x, cy = p.y + (p.t + p.b) / 2 - a.y;
          const side = x * cx + y * cy;
          const depth = Math.abs(x) * ((p.r - p.l) / 2 + 2.6) + Math.abs(y) * ((p.b - p.t) / 2 + 2.6) - Math.abs(side);
          if (depth <= 0) continue;
          // Distribute the displacement by distance along the segment.
          const v = Math.min(1, Math.max(0, (cx * dx + cy * dy) / (length * length))), u = 1 - v;
          const shift = (side < 0 ? -depth : depth) / (1 + v * v + u * u);
          error = Math.max(error, depth);
          p.x += x * shift;
          p.y += y * shift;
          a.x -= x * shift * u;
          a.y -= y * shift * u;
          b.x -= x * shift * v;
          b.y -= y * shift * v;
        }
      }
      for (const p of points) {
        const x = Math.max(6 - p.l, Math.min(p.x, width - 6 - p.r));
        const y = Math.max(6 - p.t, Math.min(p.y, height - 6 - p.b));
        error = Math.max(error, Math.abs(x - p.x), Math.abs(y - p.y));
        p.x = x;
        p.y = y;
      }
      if (error < 0.3) break;
    }
  }

  function tighten(nodes, edges, plane, w, h, geometry) {
    const frame = framing(nodes, edges, plane, w, h);
    if (Math.min(w / frame.ww, h / frame.hh) >= 0.72 || edges.some((e) => e.path.length !== 2)) return plane;
    const { pose, pierces, cut, meet } = geometry;
    if (cut(edges).pairs) return plane;
    const points = nodes.map(({ x, y, box }) => ({ l: box.l - x, r: box.r - x, t: box.t - y, b: box.b - y }));
    const segments = edges.map(({ a, b }) => [points[nodes.indexOf(a)], points[nodes.indexOf(b)]]);
    // Start in the original orientation, then try a shallow turn and two
    // different spreads at each golden-angle sample for competing branches.
    for (let step = -1; step < 24; step++) {
      const scale = step < 0 ? 0.82 : 0.72;
      const width = Math.round(w / scale), height = Math.round(h / scale);
      const k = Math.ceil(step / 3), sample = Math.max(0, step % 3);
      const angle = sample ? k * 2.399963 : -k * Math.PI / 18, spread = [1, 1.35, 1.2][sample];
      const cos = Math.cos(angle), sin = Math.sin(angle);
      nodes.forEach((n, i) => {
        const x = (n.x - frame.x) / frame.ww, y = (n.y - frame.y) / frame.hh;
        points[i].x = width * (0.5 + spread * (cos * x - sin * y));
        points[i].y = height * (0.5 + spread * (sin * x + cos * y));
      });
      relax(points, segments, width, height);
      // Candidate positions stay private until every edge and box is valid.
      const poses = nodes.map((n, i) => pose(n, points[i].x, points[i].y, n.side));
      if (poses.some(({ box }, i) => box.r > width || box.b > height ||
          poses.some((p, j) => i < j && meet(box, p.box, 4)))) continue;
      const lines = segments.map(([a, b]) => ({ path: [a, b] }));
      if (cut(lines).pairs || segments.some(([a, b]) => poses.some(({ box }, i) =>
          points[i] !== a && points[i] !== b && pierces(a, b, box, 1.8)))) continue;
      nodes.forEach((n, i) => Object.assign(n, poses[i]));
      return { ...plane, w: width, h: height };
    }
    return plane;
  }
  components.CapabilityNetworkPlacement = { dense, refine, tidy, framing, tighten };
})();
