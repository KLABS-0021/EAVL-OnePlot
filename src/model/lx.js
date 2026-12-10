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
  return { groups: [], addr: {}, trusses: [], placed: {}, showLabels: true, view: 'symbol' };
}

/**
 * Turn show groups into one record per physical fixture.
 * Names continue across groups that share a prefix: MH BEAM 01–08, then 09–12.
 */
export function expandFixtures(lx, library) {
  const out = [];
  const count = {};
  (lx.groups || []).forEach((g) => {
    const lib = library.find((l) => l.id === g.lib);
    if (!lib) return;
    const mode = lib.modes[g.mode] || lib.modes[0] || { name: '?', ch: 1 };
    for (let i = 0; i < g.qty; i++) {
      count[g.prefix] = (count[g.prefix] || 0) + 1;
      const key = g.id + ':' + i;
      const pl = (lx.placed || {})[key];
      out.push({
        key, gid: g.id, lib, libId: lib.id,
        name: (g.prefix + ' ' + pad2(count[g.prefix])).trim(),
        fid: g.fid + i,
        model: (lib.brand + ' ' + lib.model).trim(),
        mode: mode.name, ch: Math.max(1, Number(mode.ch) || 1),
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
 * into the first free space in their universe, from 001. Overlaps are allowed but reported.
 */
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
  fixtures.forEach((f) => { const o = addr[f.key]; if (o) place(f, o.u, o.a, !!o.edited); });
  fixtures.forEach((f) => {
    if (res[f.key]) return;
    const A = arr(f.u);
    let a = 1, found = false;
    while (a + f.ch - 1 <= 512) {
      let ok = true;
      for (let c = a; c < a + f.ch; c++) if (A[c]) { ok = false; a = c + 1; break; }
      if (ok) { found = true; break; }
    }
    if (found) place(f, f.u, a, false);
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
