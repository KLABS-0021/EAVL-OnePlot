// Smart guides (like Canva): while you drag something on the plan it snaps to line up with other things —
// same centre, same edge, touching edges, the room / stage centre line, equal gaps between neighbours,
// and the mirror spot of a matching item on the other side of the centre line.
// Everything is in metres. A box is { x, y, hw, hh } = centre and half width / half depth.

const near = (a, b, tol) => Math.abs(a - b) <= tol;

/**
 * me: the box being dragged (at the pointer position). others: boxes around it.
 * centreX: the room / stage centre line (x), or null. tol: how close counts as "lined up" (metres).
 * Returns { x, y, guides } — guides are lines to draw:
 *   { dir: 'v', at: x, from: y0, to: y1, kind }  /  { dir: 'h', at: y, from: x0, to: x1, kind }
 *   kind: 'align' | 'centre' | 'mirror' | 'gap'
 */
export function smartSnap(me, others, { centreX = null, tol = 0.2 } = {}) {
  const cand = { x: [], y: [] }; // [value for my centre, distance, guide]
  const offer = (axis, val, guide) => { const d = Math.abs(val - me[axis]); if (d <= tol) cand[axis].push([val, d, guide]); };
  for (const o of others) {
    // vertical lines (x): centres and edges
    [[o.x, me.x], [o.x - o.hw, me.x - me.hw], [o.x + o.hw, me.x + me.hw], [o.x - o.hw, me.x + me.hw], [o.x + o.hw, me.x - me.hw]].forEach(([line, mine]) => {
      if (near(line, mine, tol)) offer('x', me.x + (line - mine), { dir: 'v', at: line, from: Math.min(o.y - o.hh, me.y - me.hh), to: Math.max(o.y + o.hh, me.y + me.hh), kind: 'align' });
    });
    [[o.y, me.y], [o.y - o.hh, me.y - me.hh], [o.y + o.hh, me.y + me.hh], [o.y - o.hh, me.y + me.hh], [o.y + o.hh, me.y - me.hh]].forEach(([line, mine]) => {
      if (near(line, mine, tol)) offer('y', me.y + (line - mine), { dir: 'h', at: line, from: Math.min(o.x - o.hw, me.x - me.hw), to: Math.max(o.x + o.hw, me.x + me.hw), kind: 'align' });
    });
  }
  if (centreX !== null) {
    offer('x', centreX, { dir: 'v', at: centreX, from: me.y - 3, to: me.y + 3, kind: 'centre' });
    // mirror: the same spot on the other side of the centre line as a matching item
    for (const o of others) {
      if (!o.mirror || Math.abs(o.x - centreX) < 0.3) continue;
      const mx = 2 * centreX - o.x;
      if (near(mx, me.x, tol) && near(o.y, me.y, tol * 2)) {
        offer('x', mx, { dir: 'h', at: o.y, from: Math.min(o.x, mx), to: Math.max(o.x, mx), kind: 'mirror' });
        offer('y', o.y, { dir: 'h', at: o.y, from: Math.min(o.x, mx), to: Math.max(o.x, mx), kind: 'mirror' });
      }
    }
  }
  // equal gaps: between the nearest neighbour on the left and on the right in the same row (and the same up / down)
  const row = others.filter((o) => Math.abs(o.y - me.y) < Math.max(o.hh, me.hh));
  const L = row.filter((o) => o.x < me.x).sort((a, b) => b.x - a.x)[0], R = row.filter((o) => o.x > me.x).sort((a, b) => a.x - b.x)[0];
  if (L && R) {
    const x = (L.x + L.hw + R.x - R.hw) / 2;
    const gap = x - me.hw - (L.x + L.hw);
    if (gap > 0) offer('x', x, { dir: 'gap', axis: 'x', a: L.x + L.hw, b: x - me.hw, c: x + me.hw, d: R.x - R.hw, at: me.y, kind: 'gap' });
  }
  const col = others.filter((o) => Math.abs(o.x - me.x) < Math.max(o.hw, me.hw));
  const U = col.filter((o) => o.y < me.y).sort((a, b) => b.y - a.y)[0], D = col.filter((o) => o.y > me.y).sort((a, b) => a.y - b.y)[0];
  if (U && D) {
    const y = (U.y + U.hh + D.y - D.hh) / 2;
    if (y - me.hh - (U.y + U.hh) > 0) offer('y', y, { dir: 'gap', axis: 'y', a: U.y + U.hh, b: y - me.hh, c: y + me.hh, d: D.y - D.hh, at: me.x, kind: 'gap' });
  }
  const pick = (axis) => {
    if (!cand[axis].length) return { v: me[axis], g: [] };
    const best = Math.min(...cand[axis].map((c) => c[1]));
    const win = cand[axis].filter((c) => c[1] - best < 1e-6);
    const v = win[0][0];
    return { v, g: cand[axis].filter((c) => Math.abs(c[0] - v) < 1e-6).map((c) => c[2]) };
  };
  const X = pick('x'), Y = pick('y');
  const r = (n) => Math.round(n * 1000) / 1000;
  return { x: r(X.v), y: r(Y.v), guides: dedupe([...X.g, ...Y.g]) };
}
function dedupe(list) {
  const seen = new Set();
  return list.filter((g) => { const k = JSON.stringify(g); if (seen.has(k)) return false; seen.add(k); return true; });
}
