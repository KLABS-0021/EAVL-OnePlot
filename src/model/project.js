import { emptyLx } from './lx.js';
import { emptySound } from './sound.js';
import { emptyLed } from './led.js';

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
  { id: 'banquet', label: 'Banquet (rounds of 10)' },
  { id: 'theatre', label: 'Theatre rows' },
  { id: 'classroom', label: 'Classroom' },
  { id: 'cocktail', label: 'Cocktail standing' },
  { id: 'none', label: 'None' },
];

export const DEPARTMENTS = [
  { id: 'all', label: 'All', color: '#3C4757' },
  { id: 'lx', label: 'LX', color: '#1F5FD6' },
  { id: 'sound', label: 'Sound', color: '#0E9384' },
  { id: 'led', label: 'LED / Video', color: '#7A5AF8' },
];

export function createProject(info = {}) {
  const now = new Date().toISOString();
  return {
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
      revision: info.revision || 'A',
    },
    venue: {
      shape: 'rect', // 'rect' | 'L'
      width: 30,
      length: 20,
      cutWidth: 8, // L-shape: the corner cut out at the back-right
      cutLength: 6,
      stage: { preset: '12x6', w: 12, d: 6 },
      seating: 'banquet',
    },
    items: [], // building items (pillars, doors, power…)
    // Department data arrives in later steps:
    lx: emptyLx(),
    sound: emptySound(),
    led: emptyLed(),
  };
}

// Room outline as a list of corner points (metres).
export function roomPolygon(venue) {
  const W = venue.width, L = venue.length;
  if (venue.shape === 'L') {
    const cw = Math.min(venue.cutWidth, W - 1), cl = Math.min(venue.cutLength, L - 1);
    return [[0, 0], [W, 0], [W, L - cl], [W - cw, L - cl], [W - cw, L], [0, L]];
  }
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

export function stageRect(venue) {
  const s = venue.stage;
  if (!s || !s.w || !s.d) return null;
  return { x: (venue.width - s.w) / 2, y: 0, w: s.w, h: s.d };
}

// Older saved projects may miss newer fields: fill them in.
export function normalizeProject(p) {
  return { ...p, items: p.items || [], lx: { ...emptyLx(), ...(p.lx || {}) }, sound: { ...emptySound(), ...(p.sound || {}) }, led: { ...emptyLed(), ...(p.led || {}) } };
}
