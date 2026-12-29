// Truss shapes: straight (any angle), goalpost (straight on two towers), tower (upright), circle.
// A truss starts at (x, y). Straight / goalpost run `len` metres at `angle` degrees (0 = across, 90 = front-to-back).
// A circle truss is centred on (x, y), `len` = diameter. A tower stands at (x, y), its top at `trim`.
const r1 = (n) => Math.round(n * 10) / 10;
const rad = (d) => (d * Math.PI) / 180;

export const TRUSS_KINDS = [
  ['straight', 'Straight truss'],
  ['boom', 'Straight, front-to-back'],
  ['goalpost', 'Goalpost (truss on two towers)'],
  ['tower', 'Tower (upright)'],
  ['circle', 'Circle truss'],
];

export const trussKind = (t) => t.kind || 'straight';
export function trussAngle(t) { return t.angle !== undefined && t.angle !== null ? Number(t.angle) : t.dir === 'v' ? 90 : 0; }
export const isLinear = (t) => ['straight', 'goalpost'].includes(trussKind(t));

/** Is this light (its place on the plan) on this truss? By the truss's id; by name for lights saved before they had one. */
export const onTruss = (p, t) => !!p && !!t && (p.tid ? p.tid === t.id : p.pos === t.name);

/** Point a distance `s` along a straight truss. */
export function along(t, s) { const a = rad(trussAngle(t)); return { x: r1(t.x + Math.cos(a) * s), y: r1(t.y + Math.sin(a) * s) }; }
export function trussEnd(t) { return along(t, t.len); }

/** Middle of the truss (for labels, box-select, focus). */
export function trussMid(t) {
  if (!isLinear(t)) return { x: t.x, y: t.y };
  const a = rad(trussAngle(t));
  return { x: t.x + (Math.cos(a) * t.len) / 2, y: t.y + (Math.sin(a) * t.len) / 2 };
}

/** If (x, y) is close to this truss, the point on it (a light dropped there hangs on it). */
export function nearTruss(t, x, y, tol = 0.6) {
  const k = trussKind(t);
  if (k === 'tower') return Math.hypot(x - t.x, y - t.y) < Math.max(tol, 0.8) ? { x: t.x, y: t.y } : null;
  if (k === 'circle') {
    const R = t.len / 2, d = Math.hypot(x - t.x, y - t.y);
    if (Math.abs(d - R) > tol) return null;
    const a = Math.atan2(y - t.y, x - t.x);
    return { x: r1(t.x + Math.cos(a) * R), y: r1(t.y + Math.sin(a) * R) };
  }
  const a = rad(trussAngle(t)), ux = Math.cos(a), uy = Math.sin(a);
  const s = (x - t.x) * ux + (y - t.y) * uy;
  if (s < -0.3 || s > t.len + 0.3) return null;
  const px = t.x + ux * s, py = t.y + uy * s;
  if (Math.hypot(x - px, y - py) > tol) return null;
  // across / front-to-back trusses keep the light exactly on the line with tidy numbers
  return { x: r1(px), y: r1(py) };
}

/** Spread n lights evenly along / around a truss. */
export function spreadOn(t, n) {
  const k = trussKind(t);
  if (k === 'tower') return Array.from({ length: n }, () => ({ x: t.x, y: t.y }));
  if (k === 'circle') { const R = t.len / 2; return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; return { x: r1(t.x + Math.cos(a) * R), y: r1(t.y + Math.sin(a) * R) }; }); }
  const gap = t.len / n;
  return Array.from({ length: n }, (_, i) => along(t, gap * (i + 0.5)));
}

/** A new truss of a kind, sized to the stage. */
export function makeTruss(kind, { id, n, st, venue }) {
  const W = venue.width, cx = st ? st.x + st.w / 2 : W / 2;
  const base = { id, trim: 6 };
  if (kind === 'tower') return { ...base, kind: 'tower', name: `Tower ${n}`, x: r1(st ? st.x - 1 : 2), y: r1(st ? st.y + Math.min(st.h, 3) : 2), len: 0.3, trim: 4 };
  if (kind === 'circle') { const d = st ? Math.min(8, Math.max(4, st.w / 2)) : 6; return { ...base, kind: 'circle', name: `Circle ${n}`, x: r1(cx), y: r1(st ? st.front + d / 2 + 1 : 6), len: d }; }
  if (kind === 'boom') return { ...base, kind: 'straight', dir: 'v', angle: 90, name: `Boom ${n}`, len: 3, x: r1(st ? Math.max(1, st.x - 1.5) : 3), y: r1(st ? st.y + 1.5 : 1.5) };
  const len = st ? Math.max(4, st.w - 1) : 10;
  return { ...base, kind: kind === 'goalpost' ? 'goalpost' : 'straight', dir: 'h', angle: 0, name: n === 1 ? 'US Truss' : kind === 'goalpost' ? `Goalpost ${n}` : `Truss ${n}`, len, x: r1(cx - len / 2), y: r1(st ? st.y + Math.max(1, st.h / 2) : 3) };
}
