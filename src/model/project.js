import { emptyLx } from './lx.js';
import { emptySound } from './sound.js';
import { emptyLed } from './led.js';
import { emptyUtil } from './util.js';
import { emptyPixel } from './pixel.js';

// The data for one show (project). Everything is in metres.
// The room's top-left corner is (0, 0). The stage sits against the top wall (upstage).

export function newId(prefix = 'id') {
  return prefix + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
}

export const STAGE_PRESETS = [
  { id: 'none', label: 'None', w: 0, d: 0 },
  { id: '8x4', label: '8 × 4 m', w: 8, d: 4 },
  { id: '12x6', label: '12 × 6 m', w: 12, d: 6 },
  { id: '16x8', label: '16 × 8 m', w: 16, d: 8 },
  { id: 'custom', label: 'Custom…', w: null, d: null },
];

export const SEATING = [
  { id: 'banquet', label: 'Banquet (round tables)' },
  { id: 'cabaret', label: 'Cabaret (rounds, seats facing the stage)' },
  { id: 'longbanquet', label: 'Long banquet tables' },
  { id: 'theatre', label: 'Theatre rows' },
  { id: 'classroom', label: 'Classroom' },
  { id: 'herringbone', label: 'Classroom, angled (herringbone)' },
  { id: 'ushape', label: 'U-shape' },
  { id: 'boardroom', label: 'Boardroom' },
  { id: 'cocktail', label: 'Cocktail standing' },
  { id: 'none', label: 'None' },
];

export const ROOM_SHAPES = [
  ['rect', 'Rectangle'], ['L', 'L-shape'], ['T', 'T-shape'], ['U', 'U-shape'], ['round', 'Round / oval'], ['custom', 'Custom (drawn or traced)'],
];
export const STAGE_SHAPES = [['rect', 'Rectangle'], ['T', 'T-shape (with runway)'], ['round', 'Round']];

export const DEPARTMENTS = [
  { id: 'all', label: 'Overview', color: '#3C4757' },
  { id: 'lx', label: 'LX', color: '#1F5FD6' },
  { id: 'sound', label: 'SX', color: '#0E9384' },
  { id: 'led', label: 'LED/Vid', color: '#7A5AF8' },
  { id: 'pixel', label: 'Pixel', color: '#E5348A' },
  { id: 'util', label: 'Utilities', color: '#B54708' },
];

export function createProject(info = {}) {
  const now = new Date().toISOString();
  return normalizeProject({
    id: newId('p'),
    version: 1,
    createdAt: now,
    updatedAt: now,
    info: {
      event: info.event || 'Untitled event',
      venue: info.venue || '',
      date: info.date || '',
      pax: Number(info.pax) || 0,
      designer: info.designer || '',
      revision: info.revision || 'V1.0',
    },
    venue: {
      shape: 'rect', // 'rect' | 'L'
      width: 30,
      length: 20,
      cutWidth: 8, // L-shape: the corner cut out at the back-right
      cutLength: 6,
      stage: { preset: '12x6', w: 12, d: 6, shape: 'rect', runW: 2, runD: 6 },
      seating: 'banquet',
      lowPoint: '', // lowest thing hanging from the ceiling (chandelier, beam); trusses must stay below it
    },
    items: [], // building items (pillars, doors, power, stage steps…)
    // Department data arrives in later steps:
    lx: emptyLx(),
    sound: emptySound(),
    led: emptyLed(),
    util: emptyUtil(),
    pixel: emptyPixel(),
  });
}

// Room outline as a list of corner points (metres).
export function roomPolygon(venue) {
  const W = venue.width, L = venue.length;
  const cw = Math.min(venue.cutWidth ?? 8, W - 1), cl = Math.min(venue.cutLength ?? 6, L - 1);
  if (venue.shape === 'L') return [[0, 0], [W, 0], [W, L - cl], [W - cw, L - cl], [W - cw, L], [0, L]];
  if (venue.shape === 'T') { const c = Math.min(cw, W / 2 - 1); return [[0, 0], [W, 0], [W, L - cl], [W - c, L - cl], [W - c, L], [c, L], [c, L - cl], [0, L - cl]]; }
  if (venue.shape === 'U') { const c = Math.min(cw, W - 2); return [[0, 0], [W, 0], [W, L], [(W + c) / 2, L], [(W + c) / 2, L - cl], [(W - c) / 2, L - cl], [(W - c) / 2, L], [0, L]]; }
  if (venue.shape === 'round') return Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2 - Math.PI / 2; return [Math.round((W / 2 + (W / 2) * Math.cos(a)) * 1000) / 1000, Math.round((L / 2 + (L / 2) * Math.sin(a)) * 1000) / 1000]; });
  if (venue.shape === 'custom' && Array.isArray(venue.points) && venue.points.length >= 3) return venue.points;
  return [[0, 0], [W, 0], [W, L], [0, L]];
}

export function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function roomArea(venue) {
  const p = roomPolygon(venue);
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]);
  return Math.abs(a / 2);
}

// The main stage's box (against the top wall, centred). A round stage is w across.
export function stageRect(venue) {
  const s = venue.stage;
  if (!s || !s.w || !s.d) return null;
  const d = s.shape === 'round' ? s.w : s.d;
  // The stage sits centred on the back wall unless you moved it (stage.x / stage.y = its back-left corner).
  const x = s.x !== undefined && s.x !== null ? Number(s.x) : (venue.width - s.w) / 2;
  const y = s.y !== undefined && s.y !== null ? Number(s.y) : 0;
  return { x, y, w: s.w, h: d, front: y + d, rot: Number(s.rot) || 0, cx: x + s.w / 2, cy: y + d / 2 };
}
/** Turn a point (x, y) by `deg` degrees around (cx, cy). */
export function rotPt(x, y, cx, cy, deg) {
  if (!deg) return { x, y };
  const a = (deg * Math.PI) / 180, dx = x - cx, dy = y - cy;
  return { x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a) };
}
// The main stage as drawable parts: rectangles and circles (a T-stage = deck + runway).
export function stageParts(venue) {
  const st = stageRect(venue);
  if (!st) return [];
  const s = venue.stage;
  // parts are in the stage's own frame; rot / px / py turn them around the stage centre (any angle)
  const turn = { rot: st.rot, px: st.cx, py: st.cy };
  if (s.shape === 'round') return [{ type: 'circle', cx: st.x + st.w / 2, cy: st.y + st.w / 2, r: st.w / 2, ...turn }];
  const parts = [{ type: 'rect', x: st.x, y: st.y, w: st.w, h: st.h, ...turn }];
  // the runway comes off the front of the stage; runX slides it left / right (0 = centre)
  if (s.shape === 'T' && s.runW > 0 && s.runD > 0) parts.push({ type: 'rect', x: runwayX(venue), y: st.front, w: s.runW, h: s.runD, runway: true, ...turn });
  return parts;
}
/** Left edge of the T-stage runway (it can slide along the stage front). */
export function runwayX(venue) {
  const st = stageRect(venue), s = venue.stage || {};
  if (!st) return 0;
  const rw = Number(s.runW) || 2, off = Number(s.runX) || 0;
  const x = st.x + (st.w - rw) / 2 + off;
  return Math.max(st.x, Math.min(st.x + st.w - rw, x));
}
export const inStagePart = (p, x0, y0) => {
  const { x, y } = p.rot ? rotPt(x0, y0, p.px, p.py, -p.rot) : { x: x0, y: y0 };
  return p.type === 'circle' ? Math.hypot(x - p.cx, y - p.cy) <= p.r : x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h;
};
/** The box (lined up with the room) around a stage part after it is turned. */
export function partBox(p) {
  const pts = p.type === 'circle' ? [[p.cx - p.r, p.cy - p.r], [p.cx + p.r, p.cy - p.r], [p.cx - p.r, p.cy + p.r], [p.cx + p.r, p.cy + p.r]] : [[p.x, p.y], [p.x + p.w, p.y], [p.x, p.y + p.h], [p.x + p.w, p.y + p.h]];
  const q = pts.map(([a, b]) => rotPt(a, b, p.px, p.py, p.rot || 0));
  if (p.type === 'circle') { const c = rotPt(p.cx, p.cy, p.px, p.py, p.rot || 0); return { x: c.x - p.r, y: c.y - p.r, w: p.r * 2, h: p.r * 2 }; }
  const xs = q.map((v) => v.x), ys = q.map((v) => v.y);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

// Stage steps are normal items you can move; a project gets two (one each side) the first time.
function ensureSteps(p) {
  if (p.venue.stepsInit) return p;
  const st = stageRect(p.venue);
  const items = [...(p.items || [])];
  if (st && !items.some((i) => i.type === 'steps')) {
    [st.x - 0.75, st.x + st.w + 0.75].forEach((x, k) => items.push({ id: newId('i'), type: 'steps', x: Math.round(x * 100) / 100, y: Math.round((st.front - 0.45) * 100) / 100, w: 0.9, h: 1.2, rot: k ? 270 : 90 }));
  }
  return { ...p, items, venue: { ...p.venue, stepsInit: true } };
}
// The black drape behind the stage is a normal item too (move it, size it, add more), added once.
function ensureDrape(p) {
  if (p.venue.drapeInit) return p;
  const st = stageRect(p.venue);
  const items = [...(p.items || [])];
  if (st) {
    const w = Math.round(Math.min(p.venue.width, st.w + 4) * 10) / 10;
    items.push({ id: newId('i'), type: 'drape', x: Math.round((st.x + st.w / 2) * 100) / 100, y: Math.round((st.y + 0.1) * 100) / 100, w, h: 0.1, rot: 0, height: 5.8, name: 'Stage drape', stageDrape: true });
  }
  return { ...p, items, venue: { ...p.venue, drapeInit: true } };
}

// Older saved projects may miss newer fields: fill them in.
export function normalizeProject(p) {
  const v = p.venue || {};
  const out = { ...p, venue: { ...v, stage: { shape: 'rect', runW: 2, runD: 6, ...(v.stage || {}) } }, items: (p.items || []).map((i) => (i.type === 'scaffold' && (i.height === undefined || i.height === '') && i.w === 6 && i.h === 1.5 ? { ...i, height: 4 } : i)), lx: { ...emptyLx(), ...(p.lx || {}) }, sound: { ...emptySound(), ...(p.sound || {}) }, led: { ...emptyLed(), ...(p.led || {}) }, util: { ...emptyUtil(), ...(p.util || {}) }, pixel: { ...emptyPixel(), ...(p.pixel || {}) } };
  return ensureDrape(ensureSteps(out));
}

/**
 * Turn something at (x, y) so its front faces the point (tx, ty) — or turns its back to it (back = true,
 * e.g. a FOH desk: the operator stands at the front, looking at the stage). Degrees, like item.rot.
 * sign = -1 for sound items (they turn the other way round in 3D).
 */
export function faceRot(x, y, tx, ty, back = false, sign = 1) {
  let dx = tx - x, dy = ty - y;
  if (back) { dx = -dx; dy = -dy; }
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return 0;
  const deg = (Math.atan2(-dx, dy) * 180) / Math.PI * sign;
  return Math.round(((deg % 360) + 360) % 360);
}
/** The point things face: the middle of the stage (or the top-centre of the room with no stage). */
export function stageFocus(venue) {
  const r = stageRect(venue);
  return r ? { x: r.cx, y: r.cy } : { x: (venue.width || 20) / 2, y: 0 };
}

/**
 * Doors stick to a wall: the nearest wall of the room (or of a walled room such as the foyer), within `reach` m.
 * Returns { x, y, rot } with the door's front facing into the room, or null when no wall is near.
 */
export function snapDoor(venue, items, x, y, reach = 1.5) {
  const lines = [];
  const poly = roomPolygon(venue);
  const cx = poly.reduce((a, q) => a + q[0], 0) / poly.length, cy = poly.reduce((a, q) => a + q[1], 0) / poly.length;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; lines.push([a[0], a[1], b[0], b[1], cx, cy]); }
  (items || []).filter((it) => it.type === 'foyerout' || it.type === 'greenroom' || it.type === 'dressing' || it.type === 'crewroom').forEach((it) => {
    const a = ((Number(it.rot) || 0) * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a), hw = it.w / 2, hh = it.h / 2;
    const P = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([u, v]) => [it.x + u * c - v * sn, it.y + u * sn + v * c]);
    for (let i = 0; i < 4; i++) { const p0 = P[i], p1 = P[(i + 1) % 4]; lines.push([p0[0], p0[1], p1[0], p1[1], it.x, it.y]); }
  });
  let best = null;
  for (const [x1, y1, x2, y2, cx0, cy0] of lines) {
    const L = Math.hypot(x2 - x1, y2 - y1); if (L < 0.5) continue;
    const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
    const t = Math.max(0.5, Math.min(L - 0.5, (x - x1) * ux + (y - y1) * uy));
    const px = x1 + ux * t, py = y1 + uy * t, d = Math.hypot(x - px, y - py);
    // the door's front (where it swings to) faces out of the room it belongs to: doors open outwards
    let rot = (Math.atan2(uy, ux) * 180) / Math.PI;
    if (-uy * (px - cx0) + ux * (py - cy0) < 0) rot += 180;
    if (d <= reach && (!best || d < best.d)) best = { d, x: Math.round(px * 100) / 100, y: Math.round(py * 100) / 100, rot: Math.round((rot + 720) % 360) };
  }
  return best ? { x: best.x, y: best.y, rot: best.rot } : null;
}
