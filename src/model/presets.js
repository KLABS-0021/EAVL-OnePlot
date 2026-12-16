// Rig presets: one tap puts a whole lighting rig on the plot, sized to your stage and room.
// Each preset is a recipe (which lights, how many, on which truss), not a fixed drawing.
// Styles change how the lights are laid out; Shuffle tries another style, colours and movement.
import { stageRect, runwayX, rotPt } from './project.js';
import { defaultPrefix } from './lx.js';
import { spreadOn, along } from './truss.js';

const r1 = (n) => Math.round(n * 10) / 10;
const BEAM350 = 'eavl-als-beam-350', BEAM230 = 'eavl-junpro-beam-230', K10 = 'eavl-als-k10', DOT = 'eavl-als-dotline', PIX = 'eavl-als-pixel-line-ip', PAR = 'eavl-generic-led-par';

// where: US = upstage truss, DS = downstage truss, FOH = front-of-house truss, TOWERS = two side towers,
//        FLOOR = along the stage front on the floor, WALLS = uplights around the room, RUNWAY = along the runway, CIRCLE = circle truss
// mount: which list the preset is in — flown = hung on truss above, vertical = truss towers / totems / ladders / booms
// standing on the floor, floor = on the floor and stage only (for venues that don't allow rigging).
export const MOUNTS = [['flown', 'Flown rig'], ['vertical', 'Vertical truss'], ['floor', 'Floor & stage']];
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
  // Vertical truss: towers, totems, ladders and booms standing on the floor — nothing hung from the ceiling
  { id: 'totemwash', mount: 'vertical', room: 'Any room', name: 'Totem Stage Wash', note: 'Two totems out front for front light, two behind the stage for back light.', specs: [[PAR, 6, 'TOTEMS'], [K10, 4, 'TOTEMS_BACK']], moves: {}, palette: 1 },
  { id: 'ladders', mount: 'vertical', room: 'Ballroom', name: 'Concert Side Ladders', note: 'Truss ladders both sides of the stage, lights stacked up each one.', specs: [[BEAM230, 8, 'LADDERS'], [K10, 8, 'LADDERS'], [PIX, 6, 'FLOOR']], moves: { [BEAM230]: 'fan' }, palette: 2 },
  { id: 'booms', mount: 'vertical', room: 'Any room', name: 'Dance Booms', note: 'Booms in the wings with lights at shin, mid and head height, plus front totems.', specs: [[PAR, 18, 'BOOMS'], [K10, 4, 'TOTEMS']], moves: {}, palette: 3 },
  // Floor & stage only
  { id: 'uplight', mount: 'floor', room: 'Any room', name: 'Room Uplighting', note: 'Uplights around the walls plus a soft stage-front wash.', specs: [[PAR, 16, 'WALLS'], [PAR, 4, 'FLOOR']], moves: {}, palette: 4 },
  { id: 'floorpkg', mount: 'floor', room: 'Ballroom', name: 'Upstage Floor Package', note: 'Beams and bars on the stage floor upstage, pixel line on the lip.', specs: [[BEAM230, 8, 'FLOORPKG'], [DOT, 6, 'FLOORPKG'], [PIX, 6, 'FLOOR']], moves: { [BEAM230]: 'fan' }, palette: 0 },
];
export const mountOf = (p) => p.mount || 'flown';

export const STYLES = [['even', 'Even'], ['grouped', 'Grouped'], ['vshape', 'V-shape'], ['stagger', 'Staggered']];
const PALETTES = [['#7A5AF8', '#1F5FD6'], ['#FFFFFF', '#FDB022'], ['#E31B54', '#7A5AF8'], ['#12B76A', '#1F5FD6'], ['#F79009', '#FFFFFF']];
const MOVE_LIST = ['sweep', 'fan', 'circle', 'ballyhoo'];

// small seeded random, so Shuffle gives repeatable results
function rng(seed) { let x = (seed * 9301 + 49297) % 233280 || 1; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280; }; }

/**
 * Build the rig for this venue. Returns { trusses, groups, placed, state, move, summary }.
 * groups / placed use the normal LX data, so DMX auto-patch, the plot and the 3D work as usual.
 */
export function buildRig(preset, { venue, stageH = 1, library = [], style = 'even', seed = 0, idBase = 'rig', fidStart = 101 }) {
  const st0 = stageRect(venue) || { x: venue.width / 2 - 6, y: 0, w: 12, h: 6 };
  // st.h below is the stage FRONT (y of the downstage edge); y0 its back edge — so a moved stage still works
  const y0 = st0.y || 0, st = { ...st0, h: y0 + st0.h, d: st0.h };
  const W = venue.width, L = venue.length, cx = st.x + st.w / 2;
  const R = rng(seed + 1);
  const palette = PALETTES[(preset.palette + seed) % PALETTES.length];
  let n = 0;
  const tid = () => `${idBase}_t${(n += 1)}`;
  const trusses = {};
  const T = (key, t) => { if (!trusses[key]) trusses[key] = { id: tid(), trim: 6, ...t }; return trusses[key]; };
  const usLen = Math.max(4, Math.min(st.w - 1, W - 2));
  const usY = r1(y0 + Math.max(1, st.d * 0.35));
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
      case 'TOWERS': return [T('TL', { kind: 'tower', name: 'Tower SR', len: 0.3, x: r1(Math.max(1, st.x - 1)), y: r1(y0 + st.d * 0.6), trim: 4 }), T('TR', { kind: 'tower', name: 'Tower SL', len: 0.3, x: r1(Math.min(W - 1, st.x + st.w + 1)), y: r1(y0 + st.d * 0.6), trim: 4 })];
      // totems out front (front light), at the stage corners, 3 m into the audience
      case 'TOTEMS': return [T('FTL', { kind: 'tower', name: 'Totem FOH SR', len: 0.3, x: r1(Math.max(0.6, st.x - 1)), y: r1(Math.min(L - 1, st.h + 3)), trim: 4 }), T('FTR', { kind: 'tower', name: 'Totem FOH SL', len: 0.3, x: r1(Math.min(W - 0.6, st.x + st.w + 1)), y: r1(Math.min(L - 1, st.h + 3)), trim: 4 })];
      // totems just outside the upstage corners (back light)
      case 'TOTEMS_BACK': return [T('BTL', { kind: 'tower', name: 'Totem US SR', len: 0.3, x: r1(Math.max(0.6, st.x - 0.6)), y: r1(y0 + 0.6), trim: 3.5 }), T('BTR', { kind: 'tower', name: 'Totem US SL', len: 0.3, x: r1(Math.min(W - 0.6, st.x + st.w + 0.6)), y: r1(y0 + 0.6), trim: 3.5 })];
      // ladders: two each side of the stage, lights stacked up them
      case 'LADDERS': return [0.3, 0.75].flatMap((f, k) => [T('LDL' + k, { kind: 'tower', name: `Ladder SR ${k + 1}`, len: 0.3, x: r1(Math.max(0.6, st.x - 0.8)), y: r1(y0 + st.d * f), trim: 5 }), T('LDR' + k, { kind: 'tower', name: `Ladder SL ${k + 1}`, len: 0.3, x: r1(Math.min(W - 0.6, st.x + st.w + 0.8)), y: r1(y0 + st.d * f), trim: 5 })]);
      // booms: three each side in the wings, on the stage
      case 'BOOMS': return [0.25, 0.5, 0.75].flatMap((f, k) => [T('BML' + k, { kind: 'tower', name: `Boom SR ${k + 1}`, len: 0.3, x: r1(st.x + 0.4), y: r1(y0 + st.d * f), trim: r1(stageH + 2.4), boom: true }), T('BMR' + k, { kind: 'tower', name: `Boom SL ${k + 1}`, len: 0.3, x: r1(st.x + st.w - 0.4), y: r1(y0 + st.d * f), trim: r1(stageH + 2.4), boom: true })]);
      case 'CIRCLE': { const d = r1(Math.max(4, Math.min(10, st.w * 0.6))); const cy = Math.max(d / 2 + 0.5, y0 + (venue.stage && venue.stage.shape === 'round' ? st.w / 2 : st.d / 2 + 0.5)); return [T('CIRCLE', { kind: 'circle', name: 'Circle Truss', len: d, x: r1(cx), y: r1(cy), trim: 6.5 })]; }
      case 'RUNWAY': {
        const s = venue.stage || {}, rw = s.shape === 'T' ? s.runW || 2 : 2, rd = s.shape === 'T' ? s.runD || 6 : Math.min(8, L - st.h - 2);
        const rcx = s.shape === 'T' ? runwayX(venue) + rw / 2 : cx;
        return [T('RWL', { kind: 'straight', name: 'Runway L', len: r1(rd), x: r1(rcx - rw / 2 - 1), y: r1(st.h), angle: 90, dir: 'v' }), T('RWR', { kind: 'straight', name: 'Runway R', len: r1(rd), x: r1(rcx + rw / 2 + 1), y: r1(st.h), angle: 90, dir: 'v' })];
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
    list.forEach((s, j) => {
      const p = { ...spots[j], rot: 0, pos: t.name };
      // upright truss: stack the lights up it (booms: shin, mid, head height above the stage; towers: down from the top)
      if (t.kind === 'tower') p.h = t.boom ? r1(stageH + 0.4 + 0.8 * (j % 3)) : r1(Math.max(0.8, t.trim - 0.2 - 0.55 * j));
      placed[`${s.g.id}:${s.i}`] = p;
    });
  });
  // floor lights: along the stage front, or uplights around the walls
  const byWhere = {};
  floor.forEach((s) => { (byWhere[s.where] = byWhere[s.where] || []).push(s); });
  Object.entries(byWhere).forEach(([where, list]) => {
    if (where === 'FLOORPKG') {
      // upstage on the stage floor, across the stage
      const len = st.w - 1.5;
      list.forEach((s, j) => { placed[`${s.g.id}:${s.i}`] = { x: r1(st.x + 0.75 + (list.length === 1 ? len / 2 : (len * j) / (list.length - 1))), y: r1(y0 + 0.7 + (j % 2) * 0.5), rot: 0, pos: 'Floor', h: r1(stageH + 0.3) }; });
    } else if (where === 'FLOOR') {
      const len = st.w - 1;
      list.forEach((s, j) => { placed[`${s.g.id}:${s.i}`] = { x: r1(st.x + 0.5 + (list.length === 1 ? len / 2 : (len * j) / (list.length - 1))), y: r1(st.h + 0.3), rot: 0, pos: 'Floor' }; });
    } else {
      // walls: side walls and the back wall, 0.4 m in from the wall
      const per = list.length, side = Math.ceil(per * 0.35), back = per - side * 2;
      const pts = [];
      for (let j = 0; j < side; j++) { const y = r1(Math.min(L - 1, st.h + 2) + ((Math.max(2, L - st.h - 4)) * (j + 0.5)) / side); pts.push([0.4, Math.min(L - 0.5, y)], [r1(W - 0.4), Math.min(L - 0.5, y)]); }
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
      let ax = p.x, aimY = p.pos === 'Floor' ? p.y : Math.min(L - 1, Math.max(p.y + 4, st.h + 3));
      const tr = Object.values(trusses).find((z) => z.name === p.pos);
      if (tr && tr.kind === 'circle') { ax = r1(tr.x + (p.x - tr.x) * 0.4); aimY = tr.y + (p.y - tr.y) * 0.4; } // circle: light the stage under it
      else if (tr && tr.kind === 'tower' && tr.boom) { ax = r1(cx); aimY = p.y; }                     // booms light across the stage
      else if (tr && tr.kind === 'tower' && p.y > st.h) { ax = r1(cx); aimY = r1(y0 + st.d * 0.5); } // front totems light the stage
      else if (tr && tr.kind === 'tower') { ax = r1(cx); aimY = r1(Math.min(L - 1, st.h + 1)); }  // back light / ladders
      else if (p.pos === 'Floor' && p.y < st.h && p.h) aimY = Math.min(L - 1, st.h + 5);          // upstage floor lights point out
      state[key] = { color, intensity: 100, ax, ay: r1(aimY), ...(mvType ? { move: { type: mvType, speed: 0.8 + (k % 3) * 0.3, size: 3 } } : {}) };
    }
  });

  // a turned stage: build the rig as if it were straight, then turn everything with the stage
  const rot = st0.rot || 0;
  if (rot && st0.cx !== undefined) {
    const T2 = (x, y) => { const q = rotPt(x, y, st0.cx, st0.cy, rot); return { x: r1(q.x), y: r1(q.y) }; };
    Object.values(trusses).forEach((t) => { Object.assign(t, T2(t.x, t.y)); if (t.kind === 'straight' || t.kind === 'goalpost') { t.angle = (((Number(t.angle) || 0) + rot) % 360 + 360) % 360; t.dir = t.angle % 180 === 90 ? 'v' : 'h'; } });
    Object.values(placed).forEach((p) => { Object.assign(p, T2(p.x, p.y)); p.rot = (((Number(p.rot) || 0) + rot) % 360 + 360) % 360; });
    Object.values(state).forEach((q) => { const a = T2(q.ax, q.ay); q.ax = a.x; q.ay = a.y; });
  }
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
