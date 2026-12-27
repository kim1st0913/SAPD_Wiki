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
  components.CapabilityNetworkPlacement = { dense, refine };
})();
