// Designed looks: every light gets a JOB (front light, back light, side light, beam, bar, wall uplight…)
// and each look sets colour, level, zoom and movement by job — the way a lighting designer builds cues.
//   Front light  = warm white on the performers' faces (never saturated colour).
//   Back / top   = the main colour (colour A).
//   Side light   = the second colour (colour B) for shape.
//   Beams        = the show: off for speeches, tight beams for the show, moving only in the party look.
//   Bars / walls = room colour.
import { onTruss } from './truss.js';
import { stageRect, rotPt } from './project.js';
import { opticsOf } from './showlight.js';

export const FRONT_WHITE = '#FFE4C4'; // warm white, about 3200 K: skin looks natural on camera

// Pro colour pairs: A = main colour, B = second colour.
export const LOOK_PALETTES = [
  { id: 'blue', name: 'Deep blue & white', a: '#2D5BFF', b: '#FFFFFF' },
  { id: 'gold', name: 'Gold & warm white', a: '#FF9A1F', b: '#FFD8A0' },
  { id: 'magenta', name: 'Magenta & congo', a: '#FF2BD6', b: '#5B2DFF' },
  { id: 'cyan', name: 'Cyan & blue', a: '#1FE3FF', b: '#2D5BFF' },
  { id: 'amber', name: 'Amber & white', a: '#FF9A1F', b: '#FFFFFF' },
  { id: 'red', name: 'Red & amber', a: '#FF2020', b: '#FF9A1F' },
  { id: 'congo', name: 'Congo & cyan', a: '#5B2DFF', b: '#1FE3FF' },
];

export const ROLE_LABEL = { front: 'Front light', back: 'Back light', side: 'Side light', beam: 'Beams', bar: 'Bars', wall: 'Wall uplights', aud: 'Audience', effect: 'Strobes / blinders', none: 'Other' };

const BEAMISH = new Set(['Moving Head Beam', 'Moving Head Hybrid', 'Moving Head Spot']);
const EFFECTS = new Set(['Strobe', 'Blinder']);

/**
 * The job of one light from its type and where it hangs.
 * f = expanded fixture ({ type, lib, placed }), trusses = lx.trusses, venue = project venue.
 */
export function roleOf(f, trusses = [], venue = null) {
  const p = f.placed;
  if (!p) return 'none';
  const type = f.type || (f.lib && f.lib.type) || '';
  if (type === 'Haze / Smoke / Effect') return 'none';
  if (BEAMISH.has(type)) return 'beam';
  if (type === 'LED Bar') return 'bar';
  if (EFFECTS.has(type)) return 'effect';
  if (type === 'Followspot') return 'front';
  const tr = trusses.find((t) => onTruss(p, t));
  if (tr && tr.aud) return 'aud';
  const st = venue && stageRect(venue);
  if (!st) return 'back';
  // look at the light as if the stage were straight
  const q = st.rot ? rotPt(p.x, p.y, st.cx, st.cy, -st.rot) : { x: p.x, y: p.y };
  const onStageX = q.x > st.x - 1.2 && q.x < st.x + st.w + 1.2;
  if (p.pos === 'Floor' && (!onStageX || q.y > st.front + 2)) return 'wall';
  if (tr && (tr.side || tr.boom)) return 'side';
  if (q.y > st.front + 0.3) return 'front';
  if (tr && tr.kind === 'tower' && !onStageX) return 'side';
  return 'back';
}

// Look recipes: what each job does in each look. c = 'A' | 'B' | 'F' (front white) | 'W' (open white) | 'AB' (alternate).
const RECIPES = {
  walkin: {
    name: 'Walk-in',
    front: { i: 0 }, back: { c: 'A', i: 55 }, side: { c: 'B', i: 40 },
    beam: { c: 'A', i: 40, gobo: 'breakup', move: { type: 'sweep', speed: 0.4, size: 1.5 } },
    bar: { c: 'A', i: 40 }, wall: { c: 'A', i: 85 }, aud: { c: 'A', i: 55 }, effect: { i: 0 },
  },
  speech: {
    name: 'Speech',
    front: { c: 'F', i: 90, wide: true }, back: { c: 'A', i: 65 }, side: { c: 'A', i: 45 },
    beam: { i: 0 }, bar: { c: 'A', i: 20 }, wall: { c: 'A', i: 70 }, aud: { c: 'A', i: 35 }, effect: { i: 0 },
  },
  show: {
    name: 'Show',
    front: { c: 'F', i: 80 }, back: { c: 'A', i: 100 }, side: { c: 'B', i: 85 },
    beam: { c: 'B', i: 85, tight: true }, bar: { c: 'B', i: 80 }, wall: { c: 'A', i: 85 }, aud: { c: 'B', i: 70 }, effect: { i: 0 },
  },
  party: {
    name: 'Party',
    front: { c: 'F', i: 20 }, back: { c: 'B', i: 100 }, side: { c: 'A', i: 100 },
    beam: { c: 'AB', i: 100, tight: true, move: 'preset' }, bar: { c: 'AB', i: 100 }, wall: { c: 'B', i: 100 },
    aud: { c: 'AB', i: 100, move: { type: 'ballyhoo', speed: 0.7, size: 2 } }, effect: { c: 'W', i: 60 },
  },
};
export const LOOK_ORDER = ['walkin', 'speech', 'show', 'party'];

const colourOf = (code, pal, k) => (code === 'A' ? pal.a : code === 'B' ? pal.b : code === 'F' ? FRONT_WHITE : code === 'W' ? '#FFFFFF' : code === 'AB' ? (k % 2 ? pal.b : pal.a) : pal.a);

/**
 * One look for a rig.
 * lights = [{ key, role, lib, ax, ay }] (ax / ay = where it points), pal = palette, partyMove = movement type for beams.
 */
export function makeLook(kind, lights, pal, { partyMove = 'fan', id } = {}) {
  const r = RECIPES[kind];
  const state = {};
  const count = {};
  lights.forEach((L) => {
    const rule = r[L.role] || { i: 0 };
    const k = (count[L.role] = (count[L.role] || 0) + 1) - 1;
    const s = { color: colourOf(rule.c, pal, k), intensity: rule.i, ax: L.ax, ay: L.ay, ...(L.az !== undefined ? { az: L.az } : {}) };
    const o = opticsOf(L.lib);
    if (rule.tight) { s.width = o.zoom[0]; if (o.modes) s.mode = 'beam'; s.gobo = 'open'; }
    if (rule.wide) s.width = Math.min(o.zoom[1], Math.max(o.zoom[0], 30));
    if (rule.gobo) { s.gobo = rule.gobo; if (o.modes) s.mode = 'spot'; s.width = Math.min(o.zoom[1], Math.max(o.zoom[0], 14)); }
    const mv = rule.move === 'preset' ? { type: partyMove || 'fan', speed: 0.9, size: 3 } : rule.move;
    if (mv && mv.type && mv.type !== 'none') s.move = { ...mv };
    state[L.key] = s;
  });
  return { id: id || `look-${kind}`, name: r.name, auto: true, state, move: { type: 'none', speed: 1, size: 3 } };
}

/** The four designed looks for a rig, plus which one to start on ('show'). */
export function designLooks(lights, pal, { partyMove = 'fan', idBase = 'look', party = true } = {}) {
  const kinds = LOOK_ORDER.filter((k) => party || k !== 'party');
  const looks = kinds.map((k) => makeLook(k, lights, pal, { partyMove, id: `${idBase}-${k}` }));
  return { looks, start: looks.find((l) => l.id === `${idBase}-show`) || looks[0] };
}

/** Lights of an existing rig, ready for designLooks: uses the current aim points. */
export function lightsOf(fixtures, show, trusses, venue) {
  return fixtures.filter((f) => f.placed && f.placed.pos !== 'Parking' && f.placed.y >= 0).map((f) => {
    const s = (show && show.state && show.state[f.key]) || {};
    return { key: f.key, role: roleOf(f, trusses, venue), lib: f.lib, ax: s.ax ?? f.placed.x, ay: s.ay ?? f.placed.y + 5, az: s.az };
  });
}
