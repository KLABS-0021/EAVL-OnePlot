import { smartAim } from './smart.js';
import { onTruss } from './truss.js';
// SHOW LIGHT: a simple 2D "demo" of where each light points.
// Each light gets a colour, intensity, beam width, gobo and an aim point on the floor.
// Saved looks keep all of that; movements animate the aim points (not saved, just for showing).

export const TRIM = 6; // assumed hanging height (m) used to size the spot on the floor

// Default beam width (degrees) by fixture type.
export const DEFAULT_WIDTH = {
  'Moving Head Beam': 4, 'Moving Head Spot': 18, 'Moving Head Hybrid': 10, 'Moving Head Wash': 25,
  'Moving Head Profile': 22, PAR: 30, Strobe: 60, Blinder: 60, 'LED Bar': 25, Followspot: 8, 'Haze / Smoke / Effect': 40,
};

export const SWATCHES = [
  { name: 'Open white', hex: '#FFFFFF' }, { name: 'Warm white', hex: '#FFD8A0' }, { name: 'Red', hex: '#FF2020' },
  { name: 'Amber', hex: '#FF9A1F' }, { name: 'Yellow', hex: '#FFE433' }, { name: 'Green', hex: '#21E05A' },
  { name: 'Cyan', hex: '#1FE3FF' }, { name: 'Blue', hex: '#2D5BFF' }, { name: 'Congo', hex: '#5B2DFF' },
  { name: 'Magenta', hex: '#FF2BD6' }, { name: 'Pink', hex: '#FF7AB8' }, { name: 'UV', hex: '#7B2BFF' },
];

export const GOBOS = [
  { id: 'open', label: 'Open' }, { id: 'dots', label: 'Dots' }, { id: 'breakup', label: 'Breakup' }, { id: 'stripes', label: 'Stripes' },
  { id: 'star', label: 'Star' }, { id: 'triangles', label: 'Triangles' }, { id: 'flower', label: 'Flower' }, { id: 'rings', label: 'Rings' },
  { id: 'sun', label: 'Sun rays' }, { id: 'cross', label: 'Cross' }, { id: 'bubbles', label: 'Bubbles' }, { id: 'window', label: 'Window' },
];

// The newer gobos as SVG paths in a 0..1 box (used for the 2D plan and the 3D beams).
const f3 = (n) => Math.round(n * 1000) / 1000;
const circ = (cx, cy, r) => `M${f3(cx - r)} ${f3(cy)}a${f3(r)} ${f3(r)} 0 1 0 ${f3(r * 2)} 0a${f3(r)} ${f3(r)} 0 1 0 ${f3(-r * 2)} 0Z`;
const poly = (pts) => 'M' + pts.map(([x, y]) => `${f3(x)} ${f3(y)}`).join('L') + 'Z';
const starPts = (cx, cy, r1, r2, n) => Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? r2 : r1; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
export const GOBO_SHAPES = {
  star: poly(starPts(0.5, 0.52, 0.46, 0.19, 5)),
  triangles: [0, 1, 2].map((k) => { const a = (k / 3) * Math.PI * 2 - Math.PI / 2, cx = 0.5 + Math.cos(a) * 0.24, cy = 0.5 + Math.sin(a) * 0.24; return poly([[cx, cy - 0.17], [cx + 0.15, cy + 0.1], [cx - 0.15, cy + 0.1]]); }).join(''),
  flower: Array.from({ length: 6 }, (_, k) => { const a = (k / 6) * Math.PI * 2; return circ(0.5 + Math.cos(a) * 0.24, 0.5 + Math.sin(a) * 0.24, 0.15); }).join('') + circ(0.5, 0.5, 0.1),
  rings: circ(0.5, 0.5, 0.48) + circ(0.5, 0.5, 0.38) + circ(0.5, 0.5, 0.28) + circ(0.5, 0.5, 0.18) + circ(0.5, 0.5, 0.08),
  sun: Array.from({ length: 12 }, (_, k) => { const a = (k / 12) * Math.PI * 2, b = a + 0.12; return poly([[0.5, 0.5], [0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5], [0.5 + Math.cos(b) * 0.5, 0.5 + Math.sin(b) * 0.5]]); }).join(''),
  cross: poly([[0.4, 0], [0.6, 0], [0.6, 0.4], [1, 0.4], [1, 0.6], [0.6, 0.6], [0.6, 1], [0.4, 1], [0.4, 0.6], [0, 0.6], [0, 0.4], [0.4, 0.4]]),
  bubbles: [[0.3, 0.3, 0.12], [0.62, 0.24, 0.08], [0.72, 0.55, 0.14], [0.4, 0.66, 0.1], [0.22, 0.56, 0.06], [0.55, 0.85, 0.07], [0.82, 0.32, 0.05], [0.5, 0.45, 0.05]].map(([x, y, r]) => circ(x, y, r)).join(''),
  window: [[0.12, 0.12], [0.53, 0.12], [0.12, 0.53], [0.53, 0.53]].map(([x, y]) => poly([[x, y], [x + 0.35, y], [x + 0.35, y + 0.35], [x, y + 0.35]])).join(''),
};

// Each light can have its own movement (set for a selection of lights); otherwise the show's movement.
// Lights with the same movement move together (their own count and centre, so a fan opens around their middle).
export function movePlan(list, show) {
  const groups = new Map();
  list.forEach((b, idx) => {
    const own = show.state && show.state[b.f.key] && show.state[b.f.key].move;
    const mv = own || show.move || { type: 'none' };
    const k = JSON.stringify(mv);
    if (!groups.has(k)) groups.set(k, { mv, idx: [] });
    groups.get(k).idx.push(idx);
  });
  const out = new Array(list.length);
  groups.forEach(({ mv, idx }) => {
    const c = { x: idx.reduce((a, i) => a + list[i].ax, 0) / idx.length, y: idx.reduce((a, i) => a + list[i].ay, 0) / idx.length };
    idx.forEach((i, j) => { out[i] = { move: mv, i: j, n: idx.length, c }; });
  });
  return out;
}
export const anyMove = (show) => (show.move && show.move.type !== 'none') || Object.values(show.state || {}).some((s) => s && s.move && s.move.type !== 'none');

export const MOVES = [
  { id: 'none', label: 'Still' }, { id: 'sweep', label: 'Sweep ↔' }, { id: 'circle', label: 'Circle' },
  { id: 'fan', label: 'Fan in / out' }, { id: 'ballyhoo', label: 'Ballyhoo' },
];

export function emptyShow() {
  return { on: false, state: {}, looks: [], move: { type: 'none', speed: 1, size: 3 }, current: null };
}

/** A saved look as a full state: lights that were added after it was saved stay off (they keep where they point). */
export function lookState(look, fixtures = [], now = {}) {
  const out = JSON.parse(JSON.stringify((look && look.state) || {}));
  if (!look || !(look.auto || look.full)) return out; // an old look of your own: it never noted which lights it had
  fixtures.forEach((f) => { if (!out[f.key]) out[f.key] = { ...((now && now[f.key]) || {}), intensity: 0 }; });
  return out;
}

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

// Full beam settings for one light (defaults filled in).
export function beamOf(f, state, venue) {
  const s = (state && state[f.key]) || {};
  const p = f.placed || { x: 0, y: 0 };
  // not focused yet: it points where a light of that kind, hung there, would point on a real show
  const auto = s.ax === undefined || s.ay === undefined ? smartAim({ ...f, placed: p }, venue) : null;
  const ax = s.ax !== undefined ? s.ax : auto.ax;
  const ay = s.ay !== undefined ? s.ay : auto.ay;
  // aim height above the floor: undefined = on the floor
  const az = s.az !== undefined && s.az !== null && s.az !== '' ? Number(s.az) : auto ? auto.az : undefined;
  return {
    color: s.color || '#FFFFFF',
    intensity: s.intensity !== undefined ? Number(s.intensity) : 100,
    width: s.width !== undefined ? Number(s.width) : (DEFAULT_WIDTH[f.type] || 20),
    gobo: s.gobo || 'open',
    prism: s.prism || 0,
    mode: s.mode || 'spot',
    spin: s.spin || 'off',
    ax, ay, az,
  };
}

// Radius of the spot on the floor (m), from the beam width and the 3D throw distance.
export function spotRadius(fx, fy, ax, ay, widthDeg) {
  const d = Math.hypot(ax - fx, ay - fy);
  const throwM = Math.hypot(d, TRIM);
  return Math.max(0.2, throwM * Math.tan(((widthDeg / 2) * Math.PI) / 180));
}

// Where the aim point is at time t (seconds) for a movement.
// i = index of the light, n = how many lights, c = centre of all aim points.
export function moveAim(move, t, i, n, base, c) {
  const size = Number(move.size) || 3, w = (Number(move.speed) || 1) * 1.2;
  switch (move.type) {
    case 'sweep':
      return { x: base.x + size * Math.sin(t * w), y: base.y };
    case 'circle':
      return { x: base.x + size * Math.cos(t * w), y: base.y + size * Math.sin(t * w) };
    case 'fan': {
      const k = 1 + 0.75 * Math.sin(t * w); // 0.25 .. 1.75 times the spread
      const off = n > 1 ? 0 : size * Math.sin(t * w) * 0.5;
      return { x: c.x + (base.x - c.x) * k + off, y: c.y + (base.y - c.y) * k };
    }
    case 'ballyhoo': {
      const a = i * 2.17 + 0.5, b = i * 5.31 + 1.3;
      return {
        x: base.x + size * (0.65 * Math.sin(t * w * 0.9 + a) + 0.35 * Math.sin(t * w * 1.7 + b)),
        y: base.y + size * (0.65 * Math.cos(t * w * 0.7 + b) + 0.35 * Math.sin(t * w * 1.3 + a)),
      };
    }
    default:
      return base;
  }
}

// ---------- Real optics per light (from the library, with sensible defaults by type) ----------
// style: 'single' (normal head), 'cells' (tilting bar of separate cells), 'strip' (frosted batten),
//        'beeye' (19-lens wash / beam / bee-eye)
const TYPE_OPTICS = {
  'Moving Head Beam': { style: 'single', zoom: [1, 4], prisms: [8], modes: false },
  'Moving Head Spot': { style: 'single', zoom: [12, 30], prisms: [3], modes: false },
  'Moving Head Hybrid': { style: 'single', zoom: [3, 40], prisms: [3, 8], modes: true },
  'Moving Head Wash': { style: 'single', zoom: [8, 50], prisms: [], modes: false },
  'Moving Head Profile': { style: 'single', zoom: [7, 46], prisms: [3], modes: false },
  'LED Bar': { style: 'cells', zoom: [4, 50], prisms: [], modes: false, cells: 12, length: 1, tiltOnly: true },
  PAR: { style: 'single', zoom: [25, 40], prisms: [], modes: false },
  Followspot: { style: 'single', zoom: [5, 15], prisms: [], modes: false },
};
export function opticsOf(lib) {
  const base = TYPE_OPTICS[lib && lib.type] || { style: 'single', zoom: [5, 60], prisms: [], modes: false };
  const o = { ...base, ...((lib && lib.optics) || {}) };
  o.zoom = [Number(o.zoom[0]) || 1, Number(o.zoom[1]) || Number(o.zoom[0]) || 60];
  return o;
}

// How high the light hangs: its truss trim height, low on the floor, or 6 m.
export function hangHeight(f, trusses = []) {
  const p = f.placed || {};
  if (p.h !== undefined && p.h !== '') return Number(p.h);
  const t = trusses.find((tr) => onTruss(p, tr));
  if (t) return Number(t.trim) || TRIM;
  if (p.pos === 'Floor') return 0.4;
  return TRIM;
}
export const isLit = (f) => !!f.placed && f.placed.pos !== 'Parking' && f.placed.y >= 0;

// Everything to draw for one light at time t: cones + floor spots (and strips for battens).
// b = beamOf(...) plus fx, fy (light) and mx, my (aim, after movement).
export function beamShapes(b, f, t = 0, h = TRIM) {
  const o = opticsOf(f.lib);
  const width = Math.max(o.zoom[0], Math.min(o.zoom[1], b.width));
  const mode = o.modes ? b.mode || 'spot' : (o.style === 'single' && o.zoom[1] <= 6 ? 'beam' : 'spot');
  const spin = b.spin === 'fast' ? 2.4 : b.spin === 'slow' ? 0.7 : 0;
  const rot = t * spin;
  const out = [];
  const spot = (x, y, r, extra = {}) => out.push({ kind: 'spot', x, y, r, ...extra });
  const cone = (x0, y0, x1, y1, r, extra = {}) => out.push({ kind: 'cone', x0, y0, x1, y1, r, ...extra });
  const throwR = (x0, y0, x1, y1, w) => {
    const d = Math.hypot(x1 - x0, y1 - y0);
    return Math.max(0.12, Math.hypot(d, h) * Math.tan(((w / 2) * Math.PI) / 180));
  };

  if (o.style === 'cells' || o.style === 'strip') {
    // A bar: cells along its length; it can only tilt, so every cell aims the same way (out from the bar).
    const a = (((f.placed && f.placed.rot) || 0) * Math.PI) / 180;
    const ax = Math.cos(a), ay = Math.sin(a);           // along the bar
    const nx = -ay, ny = ax;                            // out from the bar
    let dist = (b.mx - b.fx) * nx + (b.my - b.fy) * ny; // how far the aim is in front of the bar
    if (o.tiltOnly === false) dist = Math.hypot(b.mx - b.fx, b.my - b.fy);
    const L = Number(o.length) || 1;
    if (o.style === 'strip') {
      const spread = Math.min(8, Math.max(0.5, Math.abs(dist)) * Math.tan(((Math.min(width, 150) / 2) * Math.PI) / 180) * 0.35);
      const e1 = { x: b.fx - (ax * L) / 2, y: b.fy - (ay * L) / 2 }, e2 = { x: b.fx + (ax * L) / 2, y: b.fy + (ay * L) / 2 };
      out.push({ kind: 'strip', pts: [e1, e2, { x: e2.x + nx * dist + ax * spread, y: e2.y + ny * dist + ay * spread }, { x: e1.x + nx * dist - ax * spread, y: e1.y + ny * dist - ay * spread }], x0: b.fx, y0: b.fy, x1: b.fx + nx * dist, y1: b.fy + ny * dist });
      return { shapes: out, width, mode: 'wash', optics: o };
    }
    const n = Number(o.cells) || 12;
    for (let i = 0; i < n; i++) {
      const k = (i - (n - 1) / 2) * (L / n);
      const cx = b.fx + ax * k, cy = b.fy + ay * k;
      const tx = cx + nx * dist, ty = cy + ny * dist;
      const r = throwR(cx, cy, tx, ty, width);
      cone(cx, cy, tx, ty, r, { w0: 0.03, cell: n });
      spot(tx, ty, r, { soft: width > 20, cell: n });
    }
    return { shapes: out, width, mode: 'spot', optics: o };
  }

  const r = throwR(b.fx, b.fy, b.mx, b.my, mode === 'wash' ? Math.max(width, 25) : width);
  if (o.style === 'beeye' && width <= 14) {
    // Bee-eye look: 19 small beams in a honeycomb, turning with the rotating lens.
    const cells = [[0, 0]];
    for (let i = 0; i < 6; i++) cells.push([Math.cos((i * Math.PI) / 3), Math.sin((i * Math.PI) / 3)]);
    for (let i = 0; i < 12; i++) { const ang = (i * Math.PI) / 6; const rr = i % 2 ? 1.73 : 2; cells.push([rr * Math.cos(ang), rr * Math.sin(ang)]); }
    const gap = r * 0.9;
    cells.forEach(([u, v]) => {
      const cu = u * Math.cos(rot) - v * Math.sin(rot), cv = u * Math.sin(rot) + v * Math.cos(rot);
      const x = b.mx + cu * gap, y = b.my + cv * gap;
      cone(b.fx, b.fy, x, y, r * 0.42, { w0: 0.05, faint: true });
      spot(x, y, r * 0.42, {});
    });
    return { shapes: out, width, mode: 'beam', optics: o };
  }
  const prism = o.prisms.includes(Number(b.prism)) ? Number(b.prism) : 0;
  if (prism) {
    // Prism: the beam splits into 3 or 8 copies around the aim point, turning with the prism.
    const off = Math.max(r * 1.6, 0.5);
    for (let i = 0; i < prism; i++) {
      const ang = rot + (i * 2 * Math.PI) / prism;
      const x = b.mx + Math.cos(ang) * off, y = b.my + Math.sin(ang) * off;
      cone(b.fx, b.fy, x, y, r, { faint: true });
      spot(x, y, r, { gobo: mode === 'wash' ? 'open' : b.gobo, rot, soft: mode === 'wash' });
    }
    return { shapes: out, width, mode, optics: o };
  }
  cone(b.fx, b.fy, b.mx, b.my, r, { hard: mode === 'beam' });
  spot(b.mx, b.my, r, { gobo: mode === 'wash' ? 'open' : b.gobo, rot, soft: mode === 'wash' || (o.style === 'beeye' && width > 14) });
  return { shapes: out, width, mode, optics: o };
}

/**
 * Where a beam lands in the room. From the lens (fx, fy at height fz) through the aim point (ax, ay at height az),
 * on to the first surface it hits: the floor, the ceiling or a wall of the room box (width W, length L, ceiling C).
 * Returns { x, y, z, n } with n = 'floor' | 'ceiling' | 'wall-x0' | 'wall-x1' | 'wall-y0' | 'wall-y1'.
 */
export function beamEnd(fx, fy, fz, ax, ay, az, room) {
  if (az === undefined || az === null || az <= 0.05) return { x: ax, y: ay, z: 0, n: 'floor' };
  const W = room.w || 30, L = room.l || 20, C = room.c || 6;
  const dx = ax - fx, dy = ay - fy, dz = Math.min(az, C + 50) - fz;
  const len = Math.hypot(dx, dy, dz) || 1;
  const ux = dx / len, uy = dy / len, uz = dz / len;
  let best = Infinity, n = 'floor';
  const test = (t, name) => { if (t > 1e-4 && t < best) { best = t; n = name; } };
  if (uz > 1e-6) test((C - fz) / uz, 'ceiling');
  if (uz < -1e-6) test((0 - fz) / uz, 'floor');
  if (ux > 1e-6) test((W - fx) / ux, 'wall-x1');
  if (ux < -1e-6) test((0 - fx) / ux, 'wall-x0');
  if (uy > 1e-6) test((L - fy) / uy, 'wall-y1');
  if (uy < -1e-6) test((0 - fy) / uy, 'wall-y0');
  if (!isFinite(best)) return { x: ax, y: ay, z: 0, n: 'floor' };
  return { x: fx + ux * best, y: fy + uy * best, z: Math.max(0, Math.min(C, fz + uz * best)), n, dist: best };
}
