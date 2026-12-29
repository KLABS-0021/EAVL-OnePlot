import { emptyShow } from './showlight.js';
// Lighting (LX) logic: fixture types, show groups → individual fixtures, DMX patch.

export const FIXTURE_TYPES = [
  'Moving Head Beam', 'Moving Head Spot', 'Moving Head Wash', 'Moving Head Profile', 'Moving Head Hybrid',
  'PAR', 'Strobe', 'Blinder', 'LED Bar', 'Followspot', 'Haze / Smoke / Effect',
];

export const TYPE_COLOR = {
  'Moving Head Beam': '#3B82F6', 'Moving Head Spot': '#8B5CF6', 'Moving Head Wash': '#10B981',
  'Moving Head Profile': '#6366F1', 'Moving Head Hybrid': '#D946EF', PAR: '#EC4899', Strobe: '#94A3B8', Blinder: '#F59E0B',
  'LED Bar': '#14B8A6', Followspot: '#EF4444', 'Haze / Smoke / Effect': '#A3A3A3',
};

// Short prefix suggestion when a model is added to a show.
export function defaultPrefix(type) {
  return ({
    'Moving Head Beam': 'MH BEAM', 'Moving Head Spot': 'MH SPOT', 'Moving Head Wash': 'MH WASH',
    'Moving Head Profile': 'MH PROFILE', 'Moving Head Hybrid': 'MH HYBRID', PAR: 'PAR', Strobe: 'STROBE', Blinder: 'BLINDER',
    'LED Bar': 'LED BAR', Followspot: 'FOLLOWSPOT', 'Haze / Smoke / Effect': 'FX',
  })[type] || 'FX';
}

export const pad2 = (n) => String(n).padStart(2, '0');
export const pad3 = (n) => String(n).padStart(3, '0');

export function emptyLx() {
  return { groups: [], addr: {}, trusses: [], placed: {}, showLabels: true, view: 'symbol', show: emptyShow(), plotGroups: [] };
}

/**
 * Turn show groups into one record per physical fixture.
 * Names continue across groups that share a prefix: MH BEAM 01–08, then 09–12.
 */
/** A mode whose real channel count nobody has filled in yet (Dotline, Pixel Line). */
export const needsCh = (mode) => !mode || !(Number(mode.ch) > 0) || (Number(mode.ch) === 1 && /set ch/i.test(mode.name || ''));
export function expandFixtures(lx, library) {
  const out = [];
  const count = {};
  (lx.groups || []).forEach((g) => {
    const lib = library.find((l) => l.id === g.lib);
    if (!lib) return;
    const mode = lib.modes[g.mode] || lib.modes[0] || { name: '?', ch: 1 };
    const own = Number(g.ch) || 0; // typed for this show, for lights whose mode has no channel count yet
    for (let i = 0; i < g.qty; i++) {
      count[g.prefix] = (count[g.prefix] || 0) + 1;
      const key = g.id + ':' + i;
      const pl = (lx.placed || {})[key];
      out.push({
        key, gid: g.id, lib, libId: lib.id,
        name: (g.prefix + ' ' + pad2(count[g.prefix])).trim(),
        fid: g.fid + i,
        model: (lib.brand + ' ' + lib.model).trim(),
        mode: mode.name, ch: Math.max(1, needsCh(mode) && own ? own : Number(mode.ch) || 1), noCh: needsCh(mode) && !own,
        u: g.u, type: lib.type,
        pos: pl ? pl.pos : g.pos || '',
        placed: pl || null,
        weight: Number(lib.weight) || 0, power: Number(lib.power) || 0,
      });
    }
  });
  return out;
}

/**
 * Work out every fixture's DMX address.
 * Fixtures with a saved address (lx.addr) keep it: ones you typed are marked "edited", the others were
 * frozen in place when you edited one, so nothing moves by itself. The rest are filled automatically
 * into the first free space in their universe, from 001; when that universe is full they go on in the next one. Overlaps are allowed but reported.
 */
export const MAX_U = 64;
export function computePatch(fixtures, addr = {}) {
  const occ = {};
  const res = {};
  const clash = new Set();
  const arr = (u) => occ[u] || (occ[u] = new Array(513).fill(null));
  const place = (f, u, a, manual) => {
    const A = arr(u);
    for (let c = a; c < a + f.ch && c <= 512; c++) {
      if (A[c] && A[c] !== f.key) { clash.add(A[c]); clash.add(f.key); } else A[c] = f.key;
    }
    if (a + f.ch - 1 > 512) clash.add(f.key);
    res[f.key] = { u, a, end: a + f.ch - 1, manual };
  };
  fixtures.forEach((f) => { const o = addr[f.key]; if (o) { place(f, o.u, o.a, !!o.edited); res[f.key].kept = !o.edited; } });
  fixtures.forEach((f) => {
    if (res[f.key]) return;
    let u = Number(f.u) || 1, a = 1, found = false;
    for (; f.ch <= 512 && u <= MAX_U; u++) {
      const A = arr(u);
      a = 1;
      while (a + f.ch - 1 <= 512) {
        let ok = true;
        for (let c = a; c < a + f.ch; c++) if (A[c]) { ok = false; a = c + 1; break; }
        if (ok) { found = true; break; }
      }
      if (found) break;
      if (!A.some(Boolean)) delete occ[u];
    }
    if (found) place(f, u, a, false);
    else { res[f.key] = { u: f.u, a: null, end: null, manual: false }; clash.add(f.key); }
  });
  return { res, occ, clash };
}

export const addrLabel = (r) => (r && r.a ? 'U' + r.u + ' / ' + pad3(r.a) : 'U? / ---');
export const rangeLabel = (r) => (r && r.a ? 'U' + r.u + ' / ' + pad3(r.a) + '–' + pad3(r.end) : '—');

/**
 * When you type an address for one fixture, every other fixture keeps the address it has now
 * (so nothing jumps around), and the typed one is marked as edited. Overlaps then show in red.
 */
export function pinAndSet(fixtures, addr, key, value) {
  const { res } = computePatch(fixtures, addr);
  const next = {};
  fixtures.forEach((f) => {
    const r = res[f.key];
    if (addr[f.key]) next[f.key] = addr[f.key];
    else if (r && r.a) next[f.key] = { u: r.u, a: r.a };
  });
  next[key] = { ...value, edited: true };
  return next;
}

/**
 * A group got another universe or mode. New universe: the whole group is addressed again there.
 * New mode (more or fewer channels): the ones you typed stay, the rest of the group and anything now in the way move.
 * fixtures = the lights as they are after the change.
 */
export function repatchGroup(fixtures, addr, gid, what) {
  if (!Object.keys(addr || {}).length) return addr;
  const mine = new Set(fixtures.filter((f) => f.gid === gid).map((f) => f.key));
  const next = Object.fromEntries(Object.entries(addr).filter(([k, o]) => !mine.has(k) || (what === 'mode' && o.edited)));
  if (what !== 'mode') return next;
  const span = (f) => { const o = next[f.key]; return o && [o.u, o.a, o.a + f.ch - 1]; };
  const typed = fixtures.filter((f) => mine.has(f.key) && next[f.key]).map(span);
  fixtures.forEach((f) => { const s = !mine.has(f.key) && span(f); if (s && !next[f.key].edited && typed.some((t) => t[0] === s[0] && t[1] <= s[2] && s[1] <= t[2])) delete next[f.key]; });
  return next;
}

// New fixtures start in "parking" rows above the room (outside the top wall), one row per type.
// They never land on top of a fixture that is already there. Drag them into place from there.
export const PARK_Y0 = -2.2;   // first row, metres above the top wall
export const PARK_ROW = 1.6;   // gap between rows
export const PARK_STEP = 1.2;  // gap between fixtures in a row
export function parkUnplaced(lx, library, roomWidth = 20) {
  const fixtures = expandFixtures(lx, library);
  const placed = { ...lx.placed };
  const rowOf = {};
  const usedRows = new Set();
  fixtures.forEach((f) => {
    const p = placed[f.key];
    if (p && p.pos === 'Parking') { rowOf[f.type] = rowOf[f.type] ?? p.y; usedRows.add(p.y); }
  });
  const rowY = (n) => Math.round((PARK_Y0 - n * PARK_ROW) * 10) / 10;
  const taken = (x, y) => Object.values(placed).some((p) => Math.abs(p.x - x) < 0.9 && Math.abs(p.y - y) < 0.9);
  fixtures.forEach((f) => {
    if (placed[f.key]) return;
    let y = rowOf[f.type];
    if (y === undefined) {
      let n = 0;
      while (usedRows.has(rowY(n))) n += 1;
      y = rowY(n); rowOf[f.type] = y; usedRows.add(y);
    }
    let x = 0.6;
    while (taken(x, y) && x < roomWidth * 4) x = Math.round((x + PARK_STEP) * 10) / 10;
    placed[f.key] = { x, y, rot: 0, pos: 'Parking' };
  });
  return placed;
}

// Line up lights in a row (dir 'h') or column (dir 'v') with an exact gap (m).
// Starts from the first light (left-most for a row, top-most for a column) and keeps its line.
// order: 'keep' (as they are now), 'alternate' (A B A B… by type), 'group' (all of one type, then the next).
export function arrangeLine(items, { dir = 'h', gap = 1.5, order = 'keep' } = {}) {
  if (!items.length) return {};
  const along = dir === 'h' ? 'x' : 'y', across = dir === 'h' ? 'y' : 'x';
  const sorted = [...items].sort((a, b) => a[along] - b[along] || a[across] - b[across]);
  const types = [...new Set(sorted.map((i) => i.type))];
  const byType = types.map((t) => sorted.filter((i) => i.type === t));
  let seq = sorted;
  if (order === 'group') seq = byType.flat();
  if (order === 'alternate') {
    seq = [];
    for (let k = 0; seq.length < sorted.length; k++) byType.forEach((list) => { if (list[k]) seq.push(list[k]); });
  }
  const start = sorted[0][along], line = sorted[0][across];
  const out = {};
  seq.forEach((it, i) => {
    const v = Math.round((start + i * gap) * 100) / 100;
    out[it.key] = dir === 'h' ? { x: v, y: line } : { x: line, y: v };
  });
  return out;
}
