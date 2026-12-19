// Items you can add to the venue ("Add item" list), grouped like on a real job.
// w × h = footprint in metres (width × depth on the plan), z = height in metres (3D).
// shape tells the 2D plot how to draw it; deck = something people stand on (stage, riser, runway, steps);
// top = a surface other things can sit on (tables, counters, DJ booth).

export const ITEM_GROUPS = [
  ['building', 'Building'],
  ['stage', 'Stage area'],
  ['foh', 'Front of house'],
  ['fnb', 'Food & drinks'],
  ['tables', 'Tables'],
  ['backstage', 'Backstage'],
  ['people', 'Audience & people'],
  ['gear', 'Gear & cases'],
  ['backline', 'Backline'],
];

const FT = 0.3048;
// Choices shown in the right panel for an item (key on the item, list of [value, label]).
const SKIRT = { key: 'skirt', label: 'Skirting', def: 'black', choices: [['white', 'White'], ['black', 'Black'], ['none', 'No skirting']] };
// face: how an item turns when placed — 'stage' = front to the stage, 'operator' = operator faces the stage
const POSE = { key: 'pose', label: 'Pose', def: 'stand', choices: [['stand', 'Standing'], ['sit', 'Sitting']] };

export const ITEM_TYPES = [
  // Building
  { id: 'pillar', group: 'building', label: 'Pillar', w: 0.8, h: 0.8, z: null, shape: 'rect', fill: '#1B2430', stroke: '#1B2430', blocks: true },
  { id: 'door', group: 'building', label: 'Door', w: 1.8, h: 0.3, z: 2.2, shape: 'door', fill: 'none', stroke: '#3C4757', blocks: false },
  { id: 'power13', group: 'building', label: 'Power 13A', w: 0.5, h: 0.5, z: null, shape: 'circle', fill: '#FFFFFF', stroke: '#3C4757', blocks: false, fixed: true },
  { id: 'power3p', group: 'building', label: 'Power 3-phase', w: 0.6, h: 0.6, z: null, shape: 'rect', fill: '#C4320A', stroke: '#C4320A', blocks: false, fixed: true },
  { id: 'smoke', group: 'building', label: 'Smoke detector', w: 0.5, h: 0.5, z: null, shape: 'smoke', fill: '#FFFFFF', stroke: '#B42318', blocks: false, fixed: true },
  { id: 'console', group: 'building', label: 'Console area (FOH)', w: 6, h: 3, z: 0.02, shape: 'area', fill: '#E8EFFC', stroke: '#1F5FD6', blocks: true },
  { id: 'foyerout', group: 'building', label: 'Foyer (outside the room)', w: 14, h: 8, z: 0.02, shape: 'room', fill: '#FBF6EA', stroke: '#B54708', blocks: false, walled: true, c3d: '#5E4A3A' },
  { id: 'foyer', group: 'building', label: 'Foyer area (inside the room)', w: 10, h: 4, z: 0.02, shape: 'area', fill: '#FBF6EA', stroke: '#B54708', blocks: false },
  { id: 'label', group: 'building', label: 'Text label', w: 3, h: 0.8, z: null, shape: 'text', fill: 'none', stroke: 'none', blocks: false },
  // Stage area (decks: people stand on them, height = how high the top is)
  { id: 'riser', group: 'stage', label: 'Stage deck / riser', w: 4, h: 2, z: 0.4, shape: 'rect', fill: '#F1F3F6', stroke: '#1B2430', blocks: true, deck: true },
  { id: 'roundstage', group: 'stage', label: 'Round stage', w: 4, h: 4, z: 0.6, shape: 'circle', fill: '#F1F3F6', stroke: '#1B2430', blocks: true, deck: true, round: true },
  { id: 'runway', group: 'stage', label: 'Runway / catwalk', w: 2, h: 8, z: 0.6, shape: 'rect', fill: '#F1F3F6', stroke: '#1B2430', blocks: true, deck: true },
  { id: 'steps', group: 'stage', label: 'Stage steps', w: 1.2, h: 0.9, z: null, shape: 'steps', fill: '#E4E7EC', stroke: '#3C4757', blocks: true, deck: true },
  { id: 'scaffold', group: 'stage', label: 'Scaffolding (for LED / set)', w: 6 * FT, h: 8 * FT, z: 5 * FT, shape: 'scaffold', fill: '#F2F4F7', stroke: '#475467', blocks: true, top: true, dept: 'led',
    heights: [[2 * FT, "2 ft (0.61 m)"], [3 * FT, "3 ft (0.91 m)"], [5 * FT, "5 ft (1.52 m)"], [5.7 * FT, "5.7 ft (1.74 m)"]] },
  { id: 'djbooth', group: 'stage', label: 'DJ booth', w: 2, h: 1, z: 1.1, shape: 'rect', fill: '#2B2D33', stroke: '#1B2430', blocks: true, top: true },
  { id: 'rostrum', group: 'stage', label: 'Rostrum / podium (with gooseneck mic)', w: 0.7, h: 0.55, z: 1.15, shape: 'rect', fill: '#6B4F3A', stroke: '#3B2A1E', blocks: true,
    opts: [{ key: 'finish', label: 'Finish', def: 'wood', choices: [['wood', 'Dark wood'], ['white', 'White'], ['black', 'Black'], ['acrylic', 'Clear acrylic']] }] },
  { id: 'dancefloor', group: 'stage', label: 'Dance floor', w: 6, h: 6, z: 0.02, shape: 'area', fill: '#EDE7F6', stroke: '#7A5AF8', blocks: true },
  { id: 'flowers', group: 'stage', label: 'Flower stand', w: 0.6, h: 0.6, z: 1.4, shape: 'circle', fill: '#FCE7F3', stroke: '#C11574', blocks: true, round: true },
  // Front of house
  { id: 'registration', group: 'foh', label: 'Registration counter', w: 3, h: 0.6, z: 1.0, shape: 'rect', fill: '#FFFFFF', stroke: '#3C4757', blocks: true, top: true },
  { id: 'backdrop', group: 'foh', label: 'Photo backdrop', w: 3, h: 0.3, z: 2.4, shape: 'rect', fill: '#E0E7FF', stroke: '#3538CD', blocks: true },
  { id: 'carpet', group: 'foh', label: 'Red carpet', w: 1.5, h: 10, z: 0.01, shape: 'area', fill: '#FEE4E2', stroke: '#B42318', blocks: false, c3d: '#8E1B22' },
  { face: 'operator', id: 'fohtable', group: 'foh', label: 'FOH table (console drape)', w: 2.4, h: 0.9, z: 0.76, shape: 'rect', fill: '#2B2D33', stroke: '#1B2430', blocks: true, top: true,
    opts: [{ key: 'drape', label: 'Console drape', def: 'black', choices: [['black', 'Black drape'], ['none', 'No drape']] }] },
  { id: 'rope', group: 'foh', label: 'Rope barrier', w: 2, h: 0.1, z: 1.0, shape: 'rect', fill: '#C9A55B', stroke: '#8A6D2F', blocks: true },
  // Food & drinks
  { id: 'buffet', group: 'fnb', label: 'Buffet line', w: 6, h: 0.9, z: 0.76, shape: 'rect', fill: '#FFFFFF', stroke: '#3C4757', blocks: true, top: true },
  { id: 'bar', group: 'fnb', label: 'Bar counter', w: 3, h: 0.7, z: 1.1, shape: 'rect', fill: '#3B2A1E', stroke: '#1B2430', blocks: true, top: true },
  { id: 'cake', group: 'fnb', label: 'Cake table', w: 1.2, h: 1.2, z: 0.76, shape: 'circle', fill: '#FFFFFF', stroke: '#3C4757', blocks: true, round: true, top: true },
  // Tables
  { id: 'ibm', group: 'tables', label: 'IBM table (narrow)', w: 1.8, h: 0.45, z: 0.76, shape: 'rect', fill: '#FFFFFF', stroke: '#3C4757', blocks: true, top: true, opts: [SKIRT] },
  { face: 'stage', id: 'chairbanquet', group: 'tables', label: 'Banquet chair', w: 0.45, h: 0.5, z: 0.95, shape: 'chair', fill: '#C9A55B', stroke: '#8A6D2F', blocks: true },
  { face: 'stage', id: 'chairplain', group: 'tables', label: 'Plain chair', w: 0.45, h: 0.5, z: 0.85, shape: 'chair', fill: '#2B2D33', stroke: '#1B2430', blocks: true },
  { id: 'oblong', group: 'tables', label: 'Oblong table', w: 1.8, h: 0.75, z: 0.76, shape: 'rect', fill: '#FFFFFF', stroke: '#3C4757', blocks: true, top: true, opts: [{ ...SKIRT, def: 'white' }] },
  { id: 'roundtable', group: 'tables', label: 'Round table', w: 1.8, h: 1.8, z: 0.76, shape: 'circle', fill: '#FFFFFF', stroke: '#3C4757', blocks: true, round: true, top: true },
  // Backstage
  { id: 'drape', group: 'backstage', label: 'Drape (pipe & drape)', w: 3, h: 0.1, z: 3, shape: 'rect', fill: '#1B2430', stroke: '#1B2430', blocks: true },
  { id: 'greenroom', group: 'backstage', label: 'Green room / holding area', w: 5, h: 4, z: 0.02, shape: 'room', fill: '#ECFDF3', stroke: '#039855', blocks: true, walled: true, c3d: '#4E6B57' },
  { id: 'dressing', group: 'backstage', label: 'Dressing room', w: 4, h: 3, z: 0.02, shape: 'room', fill: '#FDF2FA', stroke: '#C11574', blocks: true, walled: true, c3d: '#6B4E5E' },
  { id: 'crewroom', group: 'backstage', label: 'Crew / store room', w: 4, h: 3, z: 0.02, shape: 'room', fill: '#F2F4F7', stroke: '#475467', blocks: true, walled: true, c3d: '#4A4F59' },
  { id: 'crewtable', group: 'backstage', label: 'Crew table', w: 1.8, h: 0.75, z: 0.76, shape: 'rect', fill: '#F2F4F7', stroke: '#3C4757', blocks: true, top: true },
  // Building structure (warns when a truss hits it)
  { id: 'ceilbeam', group: 'building', label: 'Ceiling beam', w: 12, h: 0.6, z: 0.8, shape: 'beam', fill: '#D0D5DD', stroke: '#667085', blocks: false,
    opts: [{ key: 'depth', label: 'Beam depth (drops below the ceiling)', def: 0.8, choices: [[0.4, '0.4 m'], [0.6, '0.6 m'], [0.8, '0.8 m'], [1.0, '1.0 m'], [1.2, '1.2 m'], [1.5, '1.5 m']] }] },
  // Audience & people (real heights: men 1.85 m, women 1.65 m)
  ...[['presenter', 'Presenter / emcee'], ['singer', 'Singer'], ['keynote', 'Keynote speaker'], ['guest', 'Guest']].flatMap(([r, l]) => [
    { id: r + 'M', face: r === 'guest' ? 'stage' : undefined, group: 'people', label: l + ' (male)', w: 0.55, h: 0.4, z: 1.85, shape: 'person', fill: '#1F5FD6', stroke: '#1B2430', blocks: true, person: { sex: 'M', role: r }, opts: [POSE] },
    { id: r + 'F', face: r === 'guest' ? 'stage' : undefined, group: 'people', label: l + ' (female)', w: 0.5, h: 0.38, z: 1.65, shape: 'person', fill: '#C11574', stroke: '#1B2430', blocks: true, person: { sex: 'F', role: r }, opts: [POSE] },
  ]),
  // Gear & cases
  { id: 'flightcase', group: 'gear', label: 'Flight case (on wheels)', w: 1.2, h: 0.6, z: 0.8, shape: 'case', fill: '#2B2D33', stroke: '#98A2B3', blocks: true, top: true, tilt: true },
  { desk: true, id: 'laptop', group: 'gear', label: 'Laptop', w: 0.34, h: 0.24, z: 0.24, shape: 'rect', fill: '#C3CAD4', stroke: '#475467', blocks: false },
  { desk: true, id: 'desktop', group: 'gear', label: 'Desktop PC + monitor', w: 0.75, h: 0.35, z: 0.5, shape: 'rect', fill: '#344054', stroke: '#1B2430', blocks: false },
  // Backline (moved in the SX tab)
  { id: 'drumkit', group: 'backline', dept: 'sound', label: 'Drum kit', w: 1.8, h: 1.5, z: 1.5, shape: 'kit', fill: '#B42318', stroke: '#1B2430', blocks: true, words: 'drums kick snare cymbals',
    opts: [{ key: 'finish', label: 'Shells', def: 'red', choices: [['red', 'Red sparkle'], ['black', 'Black'], ['wood', 'Natural wood'], ['white', 'White']] }] },
  { id: 'drumriser', group: 'backline', dept: 'sound', label: 'Drum riser', w: 2.44, h: 2.44, z: 0.4, shape: 'rect', fill: '#3A3D44', stroke: '#1B2430', blocks: true, top: true, words: 'platform drum stage riser',
    heights: [[0.2, '0.2 m (8")'], [0.4, '0.4 m (16")'], [0.6, '0.6 m (24")']] },
  { id: 'gtramp', group: 'backline', dept: 'sound', label: 'Guitar amp (combo)', w: 0.65, h: 0.3, z: 0.55, shape: 'rect', fill: '#1A1B1F', stroke: '#C9A55B', blocks: true, words: 'guitar amplifier combo marshall fender' },
  { id: 'bassamp', group: 'backline', dept: 'sound', label: 'Bass amp (head + cab)', w: 0.62, h: 0.45, z: 1.25, shape: 'rect', fill: '#1A1B1F', stroke: '#98A2B3', blocks: true, words: 'bass amplifier cabinet 4x10' },
  { id: 'keys', group: 'backline', dept: 'sound', label: 'Keyboard on stand', w: 1.35, h: 0.45, z: 0.95, shape: 'rect', fill: '#2B2D33', stroke: '#D0D5DD', blocks: true, words: 'piano synth keyboard stand nord', face: 'stage',
    opts: [{ key: 'tiers', label: 'Tiers', def: 1, choices: [[1, 'One keyboard'], [2, 'Two keyboards (double stand)']] }] },
  { id: 'micstand', group: 'backline', dept: 'sound', label: 'Mic stand (boom)', w: 0.6, h: 0.6, z: 1.6, shape: 'circle', fill: '#344054', stroke: '#1B2430', blocks: false, round: false, words: 'microphone boom stand vocal' },
  { id: 'dibox', group: 'backline', dept: 'sound', label: 'DI box', w: 0.13, h: 0.1, z: 0.05, shape: 'rect', fill: '#1F5FD6', stroke: '#1B2430', blocks: false, words: 'direct input di box radial' },
  { id: 'gtrstand', group: 'backline', dept: 'sound', label: 'Guitar on stand', w: 0.4, h: 0.45, z: 1.05, shape: 'rect', fill: '#7A2E0E', stroke: '#1B2430', blocks: false, words: 'guitar bass stand instrument' },
  // Department gear (moved in its own tab)
  { desk: true, face: 'operator', id: 'ltdesk', group: 'gear', label: 'Lighting desk', w: 0.95, h: 0.6, z: 0.2, shape: 'desk', fill: '#1B2430', stroke: '#1F5FD6', blocks: false, dept: 'lx',
    opts: [{ key: 'model', label: 'Desk', def: 'tiger', choices: [['tiger', 'Avolites Tiger Touch II'], ['arena', 'Avolites Arena'], ['ma3l', 'grandMA3 light'], ['ma3f', 'grandMA3 full-size']] }] },
  { face: 'stage', id: 'camera', group: 'gear', label: 'Camera on tripod (with operator)', w: 0.9, h: 0.9, z: 1.6, shape: 'camera', fill: '#7A5AF8', stroke: '#1B2430', blocks: true, dept: 'led',
    opts: [{ key: 'op', label: 'Operator', def: 'yes', choices: [['yes', 'With operator'], ['no', 'Camera only']] }, { key: 'kind', label: 'Camera', def: 'studio', choices: [['studio', 'Broadcast (long lens)'], ['ptz', 'PTZ on stand']] }] },
  { desk: true, face: 'operator', id: 'switcher', group: 'gear', label: 'Vision switcher desk (FOH)', w: 1.2, h: 0.5, z: 0.45, shape: 'desk', fill: '#1B2430', stroke: '#7A5AF8', blocks: false, dept: 'led' },
];

// Items that move with the main stage when you drag it (its steps and its back drape).
export const movesWithStage = (it) => it.type === 'steps' || !!it.stageDrape;

export const itemType = (id) => ITEM_TYPES.find((t) => t.id === id) || ITEM_TYPES[0];
/** The value of one of an item's choices (falls back to the type's default). */
export const itemOpt = (it, key) => { const o = (itemType(it.type).opts || []).find((x) => x.key === key); return it[key] !== undefined && it[key] !== '' ? it[key] : o ? o.def : undefined; };
/** Which tab moves this item: 'venue', 'lx', 'sound' or 'led'. */
export const itemDept = (it) => itemType(it.type).dept || 'venue';

// Footprint of an item on the plan after it is turned (any angle): the box around it, lined up with the room.
// item.w × item.h are its own width and depth (before turning).
export function itemBox(item) {
  const a = (((Number(item.rot) || 0) % 360) * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const r2 = (n) => Math.round(n * 100) / 100;
  if (itemType(item.type).round) return { w: item.w, h: item.w };
  return { w: r2(item.w * c + item.h * s), h: r2(item.w * s + item.h * c) };
}
/** A plan point in the item's own coordinates (0,0 = its centre, x along its width). */
export function toItemLocal(item, x, y) {
  const a = (-(Number(item.rot) || 0) * Math.PI) / 180, dx = x - item.x, dy = y - item.y;
  return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
}
/** Is the plan point on the item? */
export function inItem(item, x, y) {
  if (itemType(item.type).round) return Math.hypot(x - item.x, y - item.y) <= item.w / 2;
  const p = toItemLocal(item, x, y);
  return Math.abs(p.x) <= item.w / 2 && Math.abs(p.y) <= item.h / 2;
}

// Height of an item's top (3D). Decks use their own height; steps match what they lead up to.
export function itemHeight(item, stageH = 1) {
  const t = itemType(item.type);
  if (item.type === 'steps') return Number(item.height ?? stageH);
  if (item.height !== undefined && item.height !== null && item.height !== '') return Number(item.height);
  return t.z ?? 0;
}

/**
 * Stage steps always hold on to the stage: they jump to the closest stage edge
 * (main stage, runway or round stage), slide along it and turn to climb onto it.
 * Returns { x, y, rot } or null when there is no stage.
 */
export function snapSteps(venue, it, x, y) {
  const st = stageRectOf(venue);
  if (!st) return null;
  const s = venue.stage || {};
  const run = it.h || 0.9, half = (it.w || 1.2) / 2;
  const r2 = (n) => Math.round(n * 100) / 100;
  const turn = (px, py, deg) => { // stage frame → room
    if (!deg) return { x: px, y: py };
    const a = (deg * Math.PI) / 180, dx = px - st.cx, dy = py - st.cy;
    return { x: st.cx + dx * Math.cos(a) - dy * Math.sin(a), y: st.cy + dx * Math.sin(a) + dy * Math.cos(a) };
  };
  const p = turn(x, y, -st.rot); // the pointer in the stage's own frame
  if (s.shape === 'round') {
    const r = st.w / 2, cx = st.x + r, cy = st.y + r;
    const a = Math.atan2(p.y - cy, p.x - cx), d = r + run / 2;
    const q = turn(cx + Math.cos(a) * d, cy + Math.sin(a) * d, st.rot);
    // rot 0 climbs toward -y; turn so it climbs toward the centre
    return { x: r2(q.x), y: r2(q.y), rot: Math.round(((a * 180) / Math.PI + 90 + 360 + st.rot) % 360) };
  }
  const rects = [{ x: st.x, y: st.y, w: st.w, h: st.h }];
  if (s.shape === 'T' && s.runW > 0 && s.runD > 0) {
    const rw = Number(s.runW) || 2, off = Number(s.runX) || 0;
    const rx = Math.max(st.x, Math.min(st.x + st.w - rw, st.x + (st.w - rw) / 2 + off));
    rects.push({ x: rx, y: st.front, w: rw, h: Number(s.runD), runway: true });
  }
  const clamp = (v, a, b) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)));
  let best = null;
  for (const R of rects) {
    // each edge: where along it, which side the steps stand on, and which way they climb
    const edges = [
      { cx: clamp(p.x, R.x + half, R.x + R.w - half), cy: R.y + R.h + run / 2, rot: 0 }, // front
      { cx: R.x - run / 2, cy: clamp(p.y, R.y + half, R.y + R.h - half), rot: 90 }, // left side
      { cx: R.x + R.w + run / 2, cy: clamp(p.y, R.y + half, R.y + R.h - half), rot: 270 }, // right side
    ];
    if (!R.runway) edges.push({ cx: clamp(p.x, R.x + half, R.x + R.w - half), cy: R.y - run / 2, rot: 180 }); // back
    for (const e of edges) {
      // steps on the main stage front must not sit on the runway
      if (!R.runway && e.rot === 0 && rects[1]) { const W = rects[1]; if (e.cx + half > W.x && e.cx - half < W.x + W.w) continue; }
      const d = Math.hypot(p.x - e.cx, p.y - e.cy);
      if (!best || d < best.d) best = { ...e, d };
    }
  }
  if (!best) return null;
  const q = turn(best.cx, best.cy, st.rot);
  return { x: r2(q.x), y: r2(q.y), rot: Math.round((best.rot + st.rot + 360) % 360) };
}
function stageRectOf(venue) {
  const s = venue && venue.stage;
  if (!s || !s.w || !s.d) return null;
  const d = s.shape === 'round' ? s.w : s.d;
  const x = s.x !== undefined && s.x !== null ? Number(s.x) : (venue.width - s.w) / 2;
  const y = s.y !== undefined && s.y !== null ? Number(s.y) : 0;
  return { x, y, w: s.w, h: d, front: y + d, rot: Number(s.rot) || 0, cx: x + s.w / 2, cy: y + d / 2 };
}

/**
 * Keep solid things from going inside each other: if `it` overlaps another solid item
 * on the same level, slide it out the shortest way so it stands beside it.
 * Surfaces (decks, tables) carry things on top instead, so they don't push.
 */
export function pushOut(it, others) {
  const solid = (o) => { const T = itemType(o.type); return T.blocks && !T.deck && !T.top && T.shape !== 'area' && T.shape !== 'room' && T.group !== 'building' && o.type !== 'drape' && !o.stageDrape; };
  if (!solid(it)) return null;
  let { x, y } = it;
  const a = itemBox(it);
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const o of others) {
      if (o.id === it.id || !solid(o)) continue;
      const b = itemBox(o);
      const ox = (a.w + b.w) / 2 - Math.abs(x - o.x), oy = (a.h + b.h) / 2 - Math.abs(y - o.y);
      if (ox <= 0.001 || oy <= 0.001) continue;
      if (ox < oy) x += (x >= o.x ? 1 : -1) * (ox + 0.02); else y += (y >= o.y ? 1 : -1) * (oy + 0.02);
      moved = true;
    }
    if (!moved) break;
  }
  const r2 = (n) => Math.round(n * 100) / 100;
  return x === it.x && y === it.y ? null : { x: r2(x), y: r2(y) };
}

/**
 * Trusses that hit the building: through a pillar, or up into a ceiling beam.
 * trusses use x, y, len, angle (deg) and trim (height of the truss, m). wallH = ceiling height.
 * Returns [{ id, name, what }].
 */
export function trussClashes(trusses, items, wallH = 6) {
  const out = [];
  const beams = items.filter((i) => i.type === 'ceilbeam'), pillars = items.filter((i) => i.type === 'pillar');
  if (!beams.length && !pillars.length) return out;
  for (const t of trusses) {
    const kind = t.kind || 'straight', trim = Number(t.trim ?? 6);
    const pts = [];
    if (kind === 'tower') pts.push([t.x, t.y]);
    else if (kind === 'circle') { const R = (t.len || 2) / 2; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; pts.push([t.x + Math.cos(a) * R, t.y + Math.sin(a) * R]); } }
    else {
      const a = ((t.angle !== undefined && t.angle !== null ? Number(t.angle) : t.dir === 'v' ? 90 : 0) * Math.PI) / 180, len = Number(t.len) || 0;
      for (let s = 0; s <= len + 1e-6; s += 0.25) pts.push([t.x + Math.cos(a) * s, t.y + Math.sin(a) * s]);
    }
    const near = (it, x, y) => { const p = toItemLocal(it, x, y); return Math.abs(p.x) <= it.w / 2 + 0.15 && Math.abs(p.y) <= it.h / 2 + 0.15; };
    const hitP = pillars.find((it) => pts.some(([x, y]) => near(it, x, y)));
    if (hitP) out.push({ id: t.id, name: t.name, what: 'goes through a pillar' });
    const hitB = beams.find((it) => trim + 0.3 > wallH - (Number(itemOpt(it, 'depth')) || 0.8) && pts.some(([x, y]) => near(it, x, y)));
    if (hitB) out.push({ id: t.id, name: t.name, what: `hits a ceiling beam (beam bottom ${Math.round((wallH - (Number(itemOpt(hitB, 'depth')) || 0.8)) * 10) / 10} m)` });
  }
  return out;
}

/**
 * Desk gear (mixer, lighting desk, laptop, PC…) always sits ON a table, never under it.
 * Finds the table (any item with a top) that the footprint touches, or the nearest one within reach,
 * and returns the spot moved just inside that table. null = no table near.
 */
export function snapToTable(items, x, y, w = 0.6, d = 0.5, skipId = null, reach = 0.8) {
  let best = null;
  for (const t of items) {
    if (t.id === skipId || !itemType(t.type).top) continue;
    const p = toItemLocal(t, x, y);
    const hw = t.w / 2, hh = t.h / 2, mw = Math.min(w / 2, hw), md = Math.min(d / 2, hh);
    const cx = Math.max(-hw + mw, Math.min(hw - mw, p.x)), cy = Math.max(-hh + md, Math.min(hh - md, p.y));
    const dist = Math.hypot(p.x - cx, p.y - cy);
    if (dist > reach) continue;
    if (!best || dist < best.dist) {
      const a = ((Number(t.rot) || 0) * Math.PI) / 180;
      best = { dist, table: t, x: Math.round((t.x + cx * Math.cos(a) - cy * Math.sin(a)) * 100) / 100, y: Math.round((t.y + cx * Math.sin(a) + cy * Math.cos(a)) * 100) / 100 };
    }
  }
  return best;
}
