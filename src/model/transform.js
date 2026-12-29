// Exact numbers for any item on the plot: position, height, rotation and size.
// Used by the right panel (typed numbers) and by the 3D Move / Rotate / Height / Scale tools,
// so both always follow the same rules (90° steps for building items, whole LED panels, etc.).
import { itemBox, itemType, itemHeight, movesWithStage } from './items.js';
import { wallSpec, tvWidth } from './led.js';
import { newId, stageRect, rotPt } from './project.js';
import { hangHeight } from './showlight.js';
import { utilType } from './util.js';
import { onTruss, nearTruss, trussKind, trussAngle, isLinear } from './truss.js';

const r1 = (n) => Math.round(n * 10) / 10;
const r2 = (n) => Math.round(n * 100) / 100;
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const deg360 = (n) => ((Math.round(n) % 360) + 360) % 360;
const step90 = (n) => ((Math.round(n / 90) * 90) % 360 + 360) % 360;
const INCH_W = 0.0254 * (16 / Math.hypot(16, 9)); // width of a 16:9 screen per inch of diagonal


export const stageHeight = (p) => Number((p.view3d && p.view3d.stageH) ?? 1);
export const riserHeight = (it, stageH = 1) => itemHeight(it, stageH);
export function wallElev(w) { return Number(w.elev ?? (w.mount === 'flown' ? 2 : 0)); }
export function speakerHeight(it, soundLib = []) {
  const lib = soundLib.find((l) => l.id === it.libId);
  return Number(it.height) || (lib && lib.type === 'Line array' ? 8 : 6);
}

// Snap a light onto a truss when it is dropped near one (otherwise it stands on the floor).
export function snapToTruss(x, y, trusses) {
  for (const t of trusses) {
    const p = nearTruss(t, x, y);
    if (p) return { x: p.x, y: p.y, pos: t.name };
  }
  return { x, y, pos: 'Floor' };
}

// Change a truss; the lights hanging on it move (and turn) with it.
export function setTruss(lx, id, patch) {
  const t = lx.trusses.find((x) => x.id === id);
  if (!t) return lx;
  const next = { ...t, ...patch };
  const dx = r1(next.x - t.x), dy = r1(next.y - t.y);
  const placed = {};
  Object.entries(lx.placed).forEach(([k, p]) => {
    if (!onTruss(p, t)) { placed[k] = p; return; }
    let q = { ...p, pos: next.name, x: r1(p.x + dx), y: r1(p.y + dy) };
    // turning the truss: its lights turn with it, around the start point
    const a0 = trussAngle(t), a1 = trussAngle(next);
    if (a0 !== a1 && isLinear(t)) {
      const d = ((a1 - a0) * Math.PI) / 180, rx = p.x - t.x, ry = p.y - t.y;
      q = { ...q, x: r1(next.x + rx * Math.cos(d) - ry * Math.sin(d)), y: r1(next.y + rx * Math.sin(d) + ry * Math.cos(d)) };
    }
    placed[k] = q;
  });
  return { ...lx, trusses: lx.trusses.map((x) => (x.id === id ? next : x)), placed };
}

/**
 * What can be changed on this item, with its current values.
 * x, y = plan position · elev = height above the floor · rot = turn in degrees
 * w = width, d = depth, tall = height of the thing itself (all metres)
 * steps tell the 3D tools how to snap; labels name the fields in the right panel.
 */
export function numbersOf(project, t, { ledLib = [], soundLib = [], fixtures = [] } = {}) {
  if (!t) return null;
  const v = project.venue;
  if (t.kind === 'model') {
    const m = project.view3d && project.view3d.model; if (!m) return null;
    return { x: Number(m.x) || 0, y: Number(m.y) || 0, elev: Number(m.lift) || 0, rot: Number(m.rot) || 0, rotStep: 5, labels: { elev: 'Raised' }, steps: {}, min: {}, title: '3D model' };
  }
  if (t.kind === 'stage') {
    if (!v.stage || !v.stage.w) return null;
    if (t.id === 'runway') return { runX: Number(v.stage.runX) || 0, runW: v.stage.runW, runD: v.stage.runD, labels: { runX: 'Slide (0 = centre)', runW: 'Runway width', runD: 'Runway length' }, steps: { runX: 0.5, runW: 0.5, runD: 0.5 }, min: { runW: 0.5, runD: 0.5 } };
    const sr = stageRect(v);
    const at = { x: r1(sr.x), y: r1(sr.y), rot: sr.rot, rotStep: 15 };
    if (v.stage.shape === 'round') return { ...at, w: v.stage.w, uniform: true, elev: stageHeight(project), labels: { w: 'Diameter', elev: 'Stage height' }, steps: { w: 0.5 }, min: { w: 1 } };
    return { ...at, w: v.stage.w, d: v.stage.d, elev: stageHeight(project), labels: { w: 'Width', d: 'Depth', elev: 'Stage height' }, steps: { w: 0.5, d: 0.5 }, min: { w: 1, d: 1 } };
  }
  if (t.kind === 'item') {
    const it = project.items.find((i) => i.id === t.id); if (!it) return null;
    const b = itemBox(it);
    const T = itemType(it.type);
    const out = { x: it.x, y: it.y, rot: it.rot || 0, rotStep: 15, labels: {}, steps: {}, min: {} };
    if (it.type === 'door') { out.w = it.w; out.labels.w = 'Door width'; out.steps.w = 0.1; out.min.w = 0.6; }
    else if (T.round) { out.w = it.w; out.uniform = true; out.labels.w = 'Diameter'; out.steps.w = 0.1; out.min.w = 0.2; }
    else if (!T.fixed) { out.w = it.w; out.d = it.h; out.steps.w = 0.1; out.steps.d = 0.1; out.min.w = 0.1; out.min.d = 0.1; }
    // height: decks (stage, riser, runway, steps) = how high the top is; other things = how tall they are
    if (T.deck) { out.elev = itemHeight(it, stageHeight(project)); out.labels.elev = it.type === 'steps' ? 'Steps height' : 'Height'; }
    else if (T.z !== null && T.z !== undefined && T.shape !== 'area') { out.tall = itemHeight(it); out.labels.tall = 'Height'; out.steps.tall = 0.1; out.min.tall = 0.05; }
    out.title = T.label;
    return out;
  }
  if (t.kind === 'truss') {
    const tr = project.lx.trusses.find((x) => x.id === t.id); if (!tr) return null;
    const k = trussKind(tr), trim = Number(tr.trim ?? 6);
    if (k === 'tower') return { x: tr.x, y: tr.y, elev: trim, labels: { elev: 'Tower height' }, steps: {}, min: {} };
    if (k === 'circle') return { x: tr.x, y: tr.y, w: tr.len, uniform: true, elev: trim, labels: { w: 'Diameter', elev: 'Trim height', x: 'Centre X', y: 'Centre Y' }, steps: { w: 0.5 }, min: { w: 1 } };
    return { x: tr.x, y: tr.y, rot: trussAngle(tr), rotStep: 15, w: tr.len, elev: trim, labels: { w: 'Length', elev: 'Trim height', x: 'Start X', y: 'Start Y', rot: 'Angle' }, steps: { w: 0.5 }, min: { w: 0.5 } };
  }
  if (t.kind === 'fixture') {
    const f = fixtures.find((z) => z.key === t.id);
    const p = project.lx.placed[t.id]; if (!p) return null;
    return { x: p.x, y: p.y, rot: p.rot || 0, rotStep: 15, hang: f ? hangHeight(f, project.lx.trusses) : null, labels: {}, steps: {}, min: {} };
  }
  if (t.kind === 'sitem') {
    const it = project.sound.items.find((i) => i.id === t.id); if (!it) return null;
    const out = { x: it.x, y: it.y, rot: it.rot || 0, rotStep: 5, labels: { rot: 'Aim angle' }, steps: {}, min: {} };
    if (it.kind === 'speaker' && it.mount === 'flown') { out.elev = speakerHeight(it, soundLib); out.labels.elev = 'Flown height'; }
    else if (it.kind === 'speaker') out.elevNote = 'Set Mounting to Flown to change the height.';
    return out;
  }
  if (t.kind === 'wall') {
    const w = project.led.walls.find((x) => x.id === t.id); if (!w) return null;
    const sp = wallSpec(w, ledLib), lib = ledLib.find((l) => l.id === w.libId);
    const pw = lib ? lib.panelW / 1000 : 0.5, ph = lib ? lib.panelH / 1000 : 0.5;
    return { x: w.x, y: w.y, rot: w.rot || 0, rotStep: 15, elev: wallElev(w), w: sp.widthM || pw, tall: sp.heightM || ph, labels: { elev: 'Bottom edge height', w: 'Width', tall: 'Height' }, steps: { w: pw, tall: ph }, min: { w: pw, tall: ph }, panels: true };
  }
  if (t.kind === 'screen') {
    const s = project.led.screens.find((x) => x.id === t.id); if (!s) return null;
    return { x: s.x, y: s.y, rot: s.rot || 0, rotStep: 15, w: tvWidth(s.size), labels: { w: 'Screen width' }, steps: { w: INCH_W }, min: { w: 10 * INCH_W }, uniform: true };
  }
  if (t.kind === 'uitem') {
    const it = (project.util.items || []).find((i) => i.id === t.id); if (!it) return null;
    return { x: it.x, y: it.y, rot: it.rot || 0, rotStep: 15, w: it.w, d: it.h, labels: {}, steps: { w: 0.1, d: 0.1 }, min: { w: 0.1, d: 0.1 }, title: utilType(it.type).label };
  }
  if (t.kind === 'table') {
    const tb = project.tables && project.tables.list.find((u) => u.id === t.id); if (!tb) return null;
    const T = project.tables;
    const out = { x: tb.x, y: tb.y, rot: tb.rot || 0, rotStep: 15, w: tb.size ?? T.size, seats: tb.seats ?? T.seats, labels: {}, steps: { w: 0.1 }, min: { w: 0.3 } };
    if (T.kind === 'desk') { out.d = tb.depth ?? T.depth; out.steps.d = 0.1; out.min.d = 0.3; out.labels.w = 'Length'; out.labels.d = 'Depth'; }
    else { out.uniform = true; out.labels.w = T.kind === 'chair' ? 'Chair size' : 'Diameter'; }
    if (T.kind === 'chair' || T.kind === 'high') delete out.seats;
    return out;
  }
  return null;
}

/** Set one number on an item (field: x, y, elev, rot, w, d, tall, seats). Returns the new project. */
export function setNumber(project, t, field, value, { ledLib = [], soundLib = [] } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n)) return project;
  const mapItems = (fn) => ({ ...project, items: project.items.map((i) => (i.id === t.id ? fn(i) : i)) });
  if (t.kind === 'model') {
    const m = project.view3d && project.view3d.model, key = { x: 'x', y: 'y', elev: 'lift', rot: 'rot' }[field];
    return m && key ? { ...project, view3d: { ...project.view3d, model: { ...m, [key]: field === 'rot' ? deg360(n) : r2(n) } } } : project;
  }
  if (t.kind === 'stage') {
    const st = project.venue.stage;
    if (field === 'elev') return { ...project, view3d: { ...(project.view3d || {}), stageH: r2(clamp(n, 0, 3)) } };
    if (field === 'x' || field === 'y') {
      const sr = stageRect(project.venue), v = project.venue;
      const nv = field === 'x' ? r1(clamp(n, 0, v.width - sr.w)) : r1(clamp(n, 0, v.length - sr.h));
      const d = nv - sr[field];
      return { ...project, venue: { ...v, stage: { ...st, [field]: nv } }, items: (project.items || []).map((i) => (movesWithStage(i) ? { ...i, [field]: r1(i[field] + d) } : i)) };
    }
    if (field === 'rot') {
      // turn the stage around its centre; its steps and drape turn with it
      const sr = stageRect(project.venue), a = deg360(n), d = a - sr.rot;
      const items = (project.items || []).map((i) => { if (!movesWithStage(i)) return i; const q = rotPt(i.x, i.y, sr.cx, sr.cy, d); return { ...i, x: r2(q.x), y: r2(q.y), rot: deg360((Number(i.rot) || 0) + d) }; });
      return { ...project, venue: { ...project.venue, stage: { ...st, rot: a } }, items };
    }
    if (field === 'runX') return { ...project, venue: { ...project.venue, stage: { ...st, runX: r1(n) } } };
    if (field === 'runW') return { ...project, venue: { ...project.venue, stage: { ...st, runW: r1(clamp(n, 0.5, st.w)) } } };
    if (field === 'runD') return { ...project, venue: { ...project.venue, stage: { ...st, runD: r1(clamp(n, 0.5, project.venue.length)) } } };
    if (field === 'w') return { ...project, venue: { ...project.venue, stage: { ...st, preset: 'custom', w: r1(clamp(n, 1, project.venue.width)) } } };
    if (field === 'd') return { ...project, venue: { ...project.venue, stage: { ...st, preset: 'custom', d: r1(clamp(n, 1, project.venue.length - 1)) } } };
    return project;
  }
  if (t.kind === 'item') {
    return mapItems((it) => {
      if (field === 'x' || field === 'y') return { ...it, [field]: r1(n) };
      if (field === 'rot') return { ...it, rot: deg360(n) };
      const T = itemType(it.type);
      if (field === 'elev' && T.deck) return { ...it, height: r2(clamp(n, 0.05, 4)) };
      if (field === 'tall') return { ...it, height: r2(clamp(n, 0.01, 30)) };
      if (field === 'w' && it.type === 'door') return { ...it, w: r1(clamp(n, 0.6, 6)) };
      if (field === 'w' && T.round) return { ...it, w: r2(clamp(n, 0.2, 60)), h: r2(clamp(n, 0.2, 60)) };
      // width / depth are the item's own (before it is turned)
      if (field === 'w') return { ...it, w: r1(clamp(n, 0.1, 200)) };
      if (field === 'd') return { ...it, h: r1(clamp(n, 0.1, 200)) };
      return it;
    });
  }
  if (t.kind === 'truss') {
    const lx = project.lx;
    if (field === 'x' || field === 'y') return { ...project, lx: setTruss(lx, t.id, { [field]: r1(n) }) };
    if (field === 'w') return { ...project, lx: setTruss(lx, t.id, { len: r1(clamp(n, 0.5, 200)) }) };
    if (field === 'elev') return { ...project, lx: setTruss(lx, t.id, { trim: r2(clamp(n, 0, 30)) }) };
    if (field === 'rot') { const a = deg360(n); return { ...project, lx: setTruss(lx, t.id, { angle: a, dir: a % 180 === 90 ? 'v' : 'h' }) }; }
    return project;
  }
  if (t.kind === 'fixture') {
    const p = project.lx.placed[t.id]; if (!p) return project;
    let q = p;
    if (field === 'rot') q = { ...p, rot: deg360(n) };
    else if (field === 'x' || field === 'y') { q = { ...p, [field]: r1(n) }; q = { ...q, ...snapToTruss(q.x, q.y, project.lx.trusses) }; if (q.y < 0 && q.pos === 'Floor') q.pos = 'Parking'; }
    return { ...project, lx: { ...project.lx, placed: { ...project.lx.placed, [t.id]: q } } };
  }
  if (t.kind === 'sitem') {
    const set = (fn) => ({ ...project, sound: { ...project.sound, items: project.sound.items.map((i) => (i.id === t.id ? fn(i) : i)) } });
    if (field === 'x' || field === 'y') return set((i) => ({ ...i, [field]: r1(n) }));
    if (field === 'rot') return set((i) => ({ ...i, rot: ((Math.round(n) + 540) % 360 + 360) % 360 - 180 }));
    if (field === 'elev') return set((i) => ({ ...i, height: r2(clamp(n, 0, 40)) }));
    return project;
  }
  if (t.kind === 'wall') {
    const set = (fn) => ({ ...project, led: { ...project.led, walls: project.led.walls.map((w) => (w.id === t.id ? fn(w) : w)) } });
    if (field === 'x' || field === 'y') return set((w) => ({ ...w, [field]: r1(n) }));
    if (field === 'rot') return set((w) => ({ ...w, rot: deg360(n) }));
    if (field === 'elev') return set((w) => ({ ...w, elev: r2(clamp(n, 0, 30)) }));
    if (field === 'w' || field === 'tall') {
      return set((w) => {
        // whole panels only: the extra strips stay, the main block gets more or fewer columns / rows
        const lib = ledLib.find((l) => l.id === w.libId); if (!lib) return w;
        const sp = wallSpec(w, ledLib);
        if (field === 'w') { const pw = lib.panelW / 1000, extra = sp.widthM - w.cols * pw; return { ...w, cols: clamp(Math.round((n - extra) / pw), 1, 200) }; }
        const ph = lib.panelH / 1000, extra = sp.heightM - w.rows * ph;
        return { ...w, rows: clamp(Math.round((n - extra) / ph), 1, 100) };
      });
    }
    return project;
  }
  if (t.kind === 'screen') {
    const set = (fn) => ({ ...project, led: { ...project.led, screens: project.led.screens.map((s) => (s.id === t.id ? fn(s) : s)) } });
    if (field === 'x' || field === 'y') return set((s) => ({ ...s, [field]: r1(n) }));
    if (field === 'rot') return set((s) => ({ ...s, rot: deg360(n) }));
    if (field === 'w') return set((s) => ({ ...s, size: clamp(Math.round(n / INCH_W), 10, 150) }));
    return project;
  }
  if (t.kind === 'uitem') {
    const set = (fn) => ({ ...project, util: { ...project.util, items: project.util.items.map((i) => (i.id === t.id ? fn(i) : i)) } });
    if (field === 'x' || field === 'y') return set((i) => ({ ...i, [field]: r1(n) }));
    if (field === 'rot') return set((i) => ({ ...i, rot: deg360(n) }));
    if (field === 'w' || field === 'd') return set((i) => ({ ...i, [field === 'w' ? 'w' : 'h']: r2(clamp(n, 0.1, 100)) }));
    return project;
  }
  if (t.kind === 'table') {
    if (!project.tables) return project;
    const set = (fn) => ({ ...project, tables: { ...project.tables, list: project.tables.list.map((u) => (u.id === t.id ? fn(u) : u)) } });
    if (field === 'x' || field === 'y') return set((u) => ({ ...u, [field]: r1(n) }));
    if (field === 'rot') return set((u) => ({ ...u, rot: deg360(n) }));
    if (field === 'w') return set((u) => ({ ...u, size: r2(clamp(n, 0.3, 6)) }));
    if (field === 'd') return set((u) => ({ ...u, depth: r2(clamp(n, 0.3, 4)) }));
    if (field === 'seats') return set((u) => ({ ...u, seats: clamp(Math.round(n), 0, 30) }));
    return project;
  }
  return project;
}

// Kinds that can be copied with Duplicate.
export const CAN_DUPLICATE = ['item', 'truss', 'sitem', 'wall', 'screen', 'table', 'uitem'];

/** Copy an item next to the original. Returns { project, target } (target = the copy). */
export function duplicateOf(project, t) {
  if (t.kind === 'item') {
    const it = project.items.find((i) => i.id === t.id); if (!it) return { project, target: t };
    const copy = { ...it, id: newId('i'), x: r1(it.x + 1), y: r1(it.y + 1) };
    return { project: { ...project, items: [...project.items, copy] }, target: { kind: 'item', id: copy.id } };
  }
  if (t.kind === 'truss') {
    const tr = project.lx.trusses.find((x) => x.id === t.id); if (!tr) return { project, target: t };
    const a = (trussAngle(tr) * Math.PI) / 180, off = trussKind(tr) === 'circle' ? tr.len + 1 : 1;
    const copy = { ...tr, id: newId('t'), name: tr.name + ' copy', x: r1(tr.x - Math.sin(a) * off), y: r1(tr.y + Math.cos(a) * off) };
    return { project: { ...project, lx: { ...project.lx, trusses: [...project.lx.trusses, copy] } }, target: { kind: 'truss', id: copy.id } };
  }
  if (t.kind === 'sitem') {
    const it = project.sound.items.find((i) => i.id === t.id); if (!it) return { project, target: t };
    const copy = { ...it, id: newId('s'), x: r1(it.x + 1), name: it.name ? it.name + ' 2' : '' };
    return { project: { ...project, sound: { ...project.sound, items: [...project.sound.items, copy] } }, target: { kind: 'sitem', id: copy.id } };
  }
  if (t.kind === 'wall') {
    const w = project.led.walls.find((x) => x.id === t.id); if (!w) return { project, target: t };
    const copy = { ...w, id: newId('w'), name: w.name + ' copy', x: r1(w.x + 2), y: r1(w.y + 2) };
    return { project: { ...project, led: { ...project.led, walls: [...project.led.walls, copy] } }, target: { kind: 'wall', id: copy.id } };
  }
  if (t.kind === 'screen') {
    const s = project.led.screens.find((x) => x.id === t.id); if (!s) return { project, target: t };
    const copy = { ...s, id: newId('tv'), name: s.name + ' copy', x: r1(s.x + 1), y: s.y };
    return { project: { ...project, led: { ...project.led, screens: [...project.led.screens, copy] } }, target: { kind: 'screen', id: copy.id } };
  }
  if (t.kind === 'uitem') {
    const it = project.util.items.find((i) => i.id === t.id); if (!it) return { project, target: t };
    const copy = { ...it, id: newId('u'), name: it.name + ' copy', x: r1(it.x + 1), y: r1(it.y + 1) };
    return { project: { ...project, util: { ...project.util, items: [...project.util.items, copy] } }, target: { kind: 'uitem', id: copy.id } };
  }
  if (t.kind === 'table' && project.tables) {
    const u = project.tables.list.find((x) => x.id === t.id); if (!u) return { project, target: t };
    const copy = { ...u, id: newId('tb'), x: r1(u.x + (project.tables.size || 1.8) + 1.2) };
    return { project: { ...project, tables: { ...project.tables, list: [...project.tables.list, copy] } }, target: { kind: 'table', id: copy.id } };
  }
  return { project, target: t };
}
