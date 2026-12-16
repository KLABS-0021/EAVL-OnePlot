// Rig presets: one tap puts a whole lighting rig on the plot, sized to your stage and room.
// Each preset is a recipe (which lights, how many, on which truss), not a fixed drawing.
// Styles change how the lights are laid out; Shuffle tries another style, colours and movement.
import { stageRect } from './project.js';
import { defaultPrefix } from './lx.js';
import { spreadOn, along } from './truss.js';

const r1 = (n) => Math.round(n * 10) / 10;
const BEAM350 = 'eavl-als-beam-350', BEAM230 = 'eavl-junpro-beam-230', K10 = 'eavl-als-k10', DOT = 'eavl-als-dotline', PIX = 'eavl-als-pixel-line-ip', PAR = 'eavl-generic-led-par';

// where: US = upstage truss, DS = downstage truss, FOH = front-of-house truss, TOWERS = two side towers,
//        FLOOR = along the stage front on the floor, WALLS = uplights around the room, RUNWAY = along the runway, CIRCLE = circle truss
export const PRESETS = [
  { id: 'talk', room: 'Small room', name: 'Talk & Panel', note: 'Clean light for speakers, nothing moving.', specs: [[K10, 4, 'US'], [PAR, 6, 'FOH']], moves: {}, palette: 1 },
  { id: 'smalldinner', room: 'Small room', name: 'Small Dinner', note: 'Soft colour and a slow sweep.', specs: [[BEAM350, 4, 'US'], [K10, 4, 'US'], [PAR, 8, 'WALLS']], moves: { [BEAM350]: 'sweep' }, palette: 4 },
  { id: 'smallparty', room: 'Small room', name: 'Small Party', note: 'Beams and bars for dancing.', specs: [[BEAM230, 4, 'US'], [K10, 4, 'US'], [DOT, 4, 'US']], moves: { [BEAM230]: 'fan' }, palette: 2 },
  { id: 'gala', room: 'Ballroom', name: 'Corporate Gala', note: 'Classic hybrid + wash rig with front light.', specs: [[BEAM350, 8, 'US'], [K10, 8, 'US'], [PAR, 6, 'FOH']], moves: { [BEAM350]: 'sweep' }, palette: 0 },
  { id: 'wedding', room: 'Ballroom', name: 'Wedding Classic', note: 'Warm stage wash, uplit walls, beams for the march-in.', specs: [[K10, 6, 'US'], [PAR, 12, 'WALLS'], [BEAM350, 4, 'DS']], moves: { [BEAM350]: 'circle' }, palette: 4 },
  { id: 'awards', room: 'Ballroom', name: 'Award Night', note: 'Big looks for winner reveals.', specs: [[BEAM350, 8, 'US'], [K10, 8, 'DS'], [DOT, 8, 'US'], [PAR, 6, 'FOH']], moves: { [BEAM350]: 'ballyhoo' }, palette: 3 },
  { id: 'band', room: 'Ballroom', name: 'Band Night', note: 'Beam fans with a pixel line on the stage lip.', specs: [[BEAM230, 8, 'US'], [K10, 8, 'US'], [PIX, 6, 'FLOOR']], moves: { [BEAM230]: 'fan' }, palette: 2 },
  { id: 'launch', room: 'Ballroom', name: 'Product Launch', note: 'Towers either side for a big reveal.', specs: [[BEAM350, 8, 'US'], [BEAM350, 4, 'TOWERS'], [K10, 8, 'DS'], [DOT, 8, 'US']], moves: { [BEAM350]: 'circle' }, palette: 0 },
  { id: 'dinnerdance', room: 'Ballroom', name: 'Dinner & Dance', note: 'Calm for dinner, party after.', specs: [[BEAM350, 8, 'US'], [K10, 8, 'US'], [PAR, 12, 'WALLS']], moves: { [BEAM350]: 'fan' }, palette: 3 },
  { id: 'largegala', room: 'Large hall', name: 'Large Gala', note: 'Two trusses of hybrids and washes.', specs: [[BEAM350, 16, 'US'], [K10, 12, 'DS'], [DOT, 8, 'US'], [PAR, 8, 'FOH']], moves: { [BEAM350]: 'sweep' }, palette: 0 },
  { id: 'concert', room: 'Large hall', name: 'Concert Style', note: 'Lots of beams and bars.', specs: [[BEAM230, 16, 'US'], [K10, 12, 'DS'], [DOT, 12, 'US'], [PIX, 8, 'FLOOR']], moves: { [BEAM230]: 'ballyhoo' }, palette: 2 },
  { id: 'conference', room: 'Large hall', name: 'Big-Screen Conference', note: 'Even light that keeps off the LED screens.', specs: [[K10, 8, 'US'], [PAR, 10, 'FOH'], [BEAM350, 4, 'DS']], moves: {}, palette: 1 },
  { id: 'runway', room: 'Special stage', name: 'Fashion Runway', note: 'Lights both sides of a T-stage runway.', specs: [[BEAM350, 8, 'RUNWAY'], [K10, 8, 'US'], [PAR, 12, 'FOH']], moves: { [BEAM350]: 'sweep' }, palette: 1 },
  { id: 'centre', room: 'Special stage', name: 'Centre Stage (round)', note: 'Circle truss over the stage.', specs: [[BEAM350, 12, 'CIRCLE'], [K10, 8, 'CIRCLE']], moves: { [BEAM350]: 'circle' }, palette: 0 },
  { id: 'dj', room: 'Special stage', name: 'DJ / Club Night', note: 'Beams, bars and pixels everywhere.', specs: [[BEAM230, 12, 'US'], [DOT, 8, 'US'], [PIX, 8, 'FLOOR'], [K10, 4, 'DS']], moves: { [BEAM230]: 'ballyhoo' }, palette: 2 },
];

export const STYLES = [['even', 'Even'], ['grouped', 'Grouped'], ['vshape', 'V-shape'], ['stagger', 'Staggered']];
const PALETTES = [['#7A5AF8', '#1F5FD6'], ['#FFFFFF', '#FDB022'], ['#E31B54', '#7A5AF8'], ['#12B76A', '#1F5FD6'], ['#F79009', '#FFFFFF']];
const MOVE_LIST = ['sweep', 'fan', 'circle', 'ballyhoo'];

// small seeded random, so Shuffle gives repeatable results
function rng(seed) { let x = (seed * 9301 + 49297) % 233280 || 1; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280; }; }

/**
 * Build the rig for this venue. Returns { trusses, groups, placed, state, move, summary }.
 * groups / placed use the normal LX data, so DMX auto-patch, the plot and the 3D work as usual.
 */
export function buildRig(preset, { venue, library = [], style = 'even', seed = 0, idBase = 'rig', fidStart = 101 }) {
  const st = stageRect(venue) || { x: venue.width / 2 - 6, y: 0, w: 12, h: 6 };
  const W = venue.width, L = venue.length, cx = st.x + st.w / 2;
  const R = rng(seed + 1);
  const palette = PALETTES[(preset.palette + seed) % PALETTES.length];
  let n = 0;
  const tid = () => `${idBase}_t${(n += 1)}`;
  const trusses = {};
  const T = (key, t) => { if (!trusses[key]) trusses[key] = { id: tid(), trim: 6, ...t }; return trusses[key]; };
  const usLen = Math.max(4, Math.min(st.w - 1, W - 2));
  const usY = r1(Math.max(1, st.h * 0.35));
  const get = (where) => {
    switch (where) {
      case 'US':
        if (style === 'vshape') {
          const half = usLen / 2 + 0.2, a = 12;
          return [T('USL', { kind: 'straight', name: 'US Truss L', len: r1(half), x: r1(cx - 0.1), y: usY, angle: 180 - a, dir: 'h' }), T('USR', { kind: 'straight', name: 'US Truss R', len: r1(half), x: r1(cx + 0.1), y: usY, angle: a, dir: 'h' })];
        }
        if (style === 'stagger') return [T('US', { kind: 'straight', name: 'US Truss', len: r1(usLen), x: r1(cx - usLen / 2), y: usY, angle: 0, dir: 'h' }), T('MS', { kind: 'straight', name: 'Mid Truss', len: r1(usLen * 0.8), x: r1(cx - usLen * 0.4), y: r1(Math.min(st.h - 1, usY + 1.6)), angle: 0, dir: 'h' })];
        return [T('US', { kind: 'straight', name: 'US Truss', len: r1(usLen), x: r1(cx - usLen / 2), y: usY, angle: 0, dir: 'h' })];
      case 'DS': { const len = Math.max(4, Math.min(st.w, W - 2)); return [T('DS', { kind: 'straight', name: 'DS Truss', len: r1(len), x: r1(cx - len / 2), y: r1(Math.max(usY + 1.5, st.h - 0.6)), angle: 0, dir: 'h' })]; }
      case 'FOH': { const len = Math.max(4, Math.min(st.w + 2, W - 4)); return [T('FOH', { kind: 'straight', name: 'FOH Truss', len: r1(len), x: r1(cx - len / 2), y: r1(Math.min(L - 2, st.h + 4)), angle: 0, dir: 'h', trim: 6.5 })]; }
      case 'TOWERS': return [T('TL', { kind: 'tower', name: 'Tower L', len: 0.3, x: r1(Math.max(1, st.x - 1)), y: r1(st.h * 0.6), trim: 4 }), T('TR', { kind: 'tower', name: 'Tower R', len: 0.3, x: r1(Math.min(W - 1, st.x + st.w + 1)), y: r1(st.h * 0.6), trim: 4 })];
      case 'CIRCLE': { const d = r1(Math.max(4, Math.min(10, st.w * 0.6))); const cy = Math.max(d / 2 + 0.5, venue.stage && venue.stage.shape === 'round' ? st.w / 2 : st.h / 2 + 0.5); return [T('CIRCLE', { kind: 'circle', name: 'Circle Truss', len: d, x: r1(cx), y: r1(cy), trim: 6.5 })]; }
      case 'RUNWAY': {
        const s = venue.stage || {}, rw = s.shape === 'T' ? s.runW || 2 : 2, rd = s.shape === 'T' ? s.runD || 6 : Math.min(8, L - st.h - 2);
        return [T('RWL', { kind: 'straight', name: 'Runway L', len: r1(rd), x: r1(cx - rw / 2 - 1), y: r1(st.h), angle: 90, dir: 'v' }), T('RWR', { kind: 'straight', name: 'Runway R', len: r1(rd), x: r1(cx + rw / 2 + 1), y: r1(st.h), angle: 90, dir: 'v' })];
      }
      default: return [];
    }
  };

  // groups: one per light model and position
  const groups = [], slots = {}; // slots[truss id] = [{ g, i }] in order
  const floor = []; // [{ g, i, where }]
  let fid = fidStart;
  preset.specs.forEach(([lib, count, where], k) => {
    const li = library.find((l) => l.id === lib);
    if (!li) return;
    const g = { id: `${idBase}_g${k + 1}`, lib, mode: 0, qty: count, prefix: defaultPrefix(li.type), fid, u: 1, pos: '' };
    fid = Math.ceil((fid + count) / 100) * 100 + 1;
    groups.push(g);
    const ts = get(where);
    if (ts.length) {
      for (let i = 0; i < count; i++) { const t = ts[i % ts.length]; (slots[t.id] = slots[t.id] || []).push({ g, i, lib }); }
    } else for (let i = 0; i < count; i++) floor.push({ g, i, where });
  });

  // place lights on each truss: even = types alternate, grouped = blocks of the same type
  const placed = {};
  Object.values(trusses).forEach((t) => {
    let list = slots[t.id] || [];
    if (!list.length) return;
    if (style === 'grouped' || t.kind === 'tower') list = [...list].sort((a, b) => a.lib.localeCompare(b.lib));
    else {
      // interleave the models: A B A B…
      const by = {}; list.forEach((s) => { (by[s.lib] = by[s.lib] || []).push(s); });
      const keys = Object.keys(by), out = [];
      for (let k = 0; out.length < list.length; k++) keys.forEach((key) => { if (by[key][k]) out.push(by[key][k]); });
      list = out;
    }
    const spots = t.kind === 'straight' ? list.map((_, j) => along(t, list.length === 1 ? t.len / 2 : 0.4 + ((t.len - 0.8) * j) / (list.length - 1))) : spreadOn(t, list.length);
    list.forEach((s, j) => { placed[`${s.g.id}:${s.i}`] = { ...spots[j], rot: 0, pos: t.name }; });
  });
  // floor lights: along the stage front, or uplights around the walls
  const byWhere = {};
  floor.forEach((s) => { (byWhere[s.where] = byWhere[s.where] || []).push(s); });
  Object.entries(byWhere).forEach(([where, list]) => {
    if (where === 'FLOOR') {
      const len = st.w - 1;
      list.forEach((s, j) => { placed[`${s.g.id}:${s.i}`] = { x: r1(st.x + 0.5 + (list.length === 1 ? len / 2 : (len * j) / (list.length - 1))), y: r1(st.h + 0.3), rot: 0, pos: 'Floor' }; });
    } else {
      // walls: side walls and the back wall, 0.4 m in from the wall
      const per = list.length, side = Math.ceil(per * 0.35), back = per - side * 2;
      const pts = [];
      for (let j = 0; j < side; j++) { const y = r1(st.h + 2 + ((L - st.h - 4) * (j + 0.5)) / side); pts.push([0.4, y], [r1(W - 0.4), y]); }
      for (let j = 0; j < Math.max(0, back); j++) pts.push([r1(2 + ((W - 4) * (j + 0.5)) / Math.max(1, back)), r1(L - 0.4)]);
      list.forEach((s, j) => { const p = pts[j] || pts[pts.length - 1]; placed[`${s.g.id}:${s.i}`] = { x: p[0], y: p[1], rot: 0, pos: 'Floor' }; });
    }
  });

  // colours and movement (the demo look)
  const state = {};
  groups.forEach((g, k) => {
    const color = palette[k % palette.length];
    const mvType = preset.moves[g.lib] ? (seed ? MOVE_LIST[Math.floor(R() * MOVE_LIST.length)] : preset.moves[g.lib]) : null;
    for (let i = 0; i < g.qty; i++) {
      const key = `${g.id}:${i}`, p = placed[key];
      if (!p) continue;
      const aimY = p.pos === 'Floor' ? p.y : Math.min(L - 1, Math.max(p.y + 4, st.h + 3));
      state[key] = { color, intensity: 100, ax: p.x, ay: r1(aimY), ...(mvType ? { move: { type: mvType, speed: 0.8 + (k % 3) * 0.3, size: 3 } } : {}) };
    }
  });

  return { trusses: Object.values(trusses), groups, placed, state, summary: rigSummary(groups, Object.values(trusses), library) };
}

/** What a rig needs: lights by model, trusses, weight, power, DMX channels and universes. */
export function rigSummary(groups, trusses, library) {
  const lights = groups.map((g) => { const li = library.find((l) => l.id === g.lib) || {}; const ch = (li.modes && li.modes[g.mode || 0] && li.modes[g.mode || 0].ch) || 0; return { name: `${li.brand || ''} ${li.model || g.lib}`.trim(), qty: g.qty, ch: ch * g.qty, kg: (Number(li.weight) || 0) * g.qty, w: (Number(li.power) || 0) * g.qty }; });
  const merged = {};
  lights.forEach((l) => { const m = merged[l.name] || (merged[l.name] = { name: l.name, qty: 0, ch: 0, kg: 0, w: 0 }); m.qty += l.qty; m.ch += l.ch; m.kg += l.kg; m.w += l.w; });
  const list = Object.values(merged);
  const ch = list.reduce((a, l) => a + l.ch, 0);
  return {
    lights: list,
    total: list.reduce((a, l) => a + l.qty, 0),
    trusses: trusses.map((t) => ({ name: t.name, kind: t.kind || 'straight', len: t.len, trim: t.trim })),
    trussMetres: r1(trusses.filter((t) => t.kind !== 'tower').reduce((a, t) => a + (t.kind === 'circle' ? Math.PI * t.len : t.len), 0)),
    kg: r1(list.reduce((a, l) => a + l.kg, 0)),
    kw: r1(list.reduce((a, l) => a + l.w, 0) / 1000),
    ch,
    universes: Math.max(1, Math.ceil(ch / 512)),
    missingWeight: list.some((l) => !l.kg),
  };
}
