// Keeps the plan true after every change, so nothing is left hanging in mid-air:
// lights belong to one truss (by its id, not its name), follow it when it gets shorter or lower, stack up a tower,
// rise and drop with the stage, and the steps stay on the edge of the stage when it changes size.
import { stageRect, rotPt, roomPolygon, pointInPolygon } from './project.js';
import { snapSteps } from './items.js';
import { nearTruss, trussKind, trussAngle, isLinear, onTruss } from './truss.js';

const r1 = (n) => Math.round(n * 10) / 10, r2 = (n) => Math.round(n * 100) / 100;
const FREE = (pos) => !pos || pos === 'Floor' || pos === 'Parking';
export const stageHOf = (p) => Number((p.view3d && p.view3d.stageH) ?? 1);

/** Give every hung light the id of its truss. A light whose truss is gone stands on the floor. */
export function linkLights(lx, prev = null) {
  const trusses = lx.trusses || [], by = new Map(trusses.map((t) => [t.id, t]));
  let changed = false;
  const placed = {};
  Object.entries(lx.placed || {}).forEach(([k, p]) => {
    let q = p;
    if (FREE(p.pos)) { if (p.tid) { q = { ...p }; delete q.tid; } } else {
      const same = trusses.filter((t) => t.name === p.pos), gone = p.tid && !by.has(p.tid);
      const d = (t) => { const n = nearTruss(t, p.x, p.y, 1); return n ? Math.hypot(n.x - p.x, n.y - p.y) : 99; };
      const mine = by.get(p.tid);
      let t = mine && mine.name === p.pos && (same.length === 1 || d(mine) < 1) ? mine : [...same].sort((a, b) => d(a) - d(b))[0];
      if (t && gone && d(t) > 1) t = null; // another truss with the same name somewhere else is not its truss
      if (t) { if (p.tid !== t.id) q = { ...p, tid: t.id }; } else { q = { ...p, pos: 'Floor' }; delete q.tid; delete q.h; }
    }
    // taken off a tower: the height it had there no longer counts
    const was = prev && prev.placed && prev.placed[k];
    if (was && was.tid && was.tid !== q.tid && q.h !== undefined && q.h === was.h) { q = { ...q }; delete q.h; }
    if (q !== p) changed = true;
    placed[k] = q;
  });
  return changed ? { ...lx, placed } : lx;
}

/** A truss got shorter, smaller or lower: its lights come along instead of staying where it used to be. */
export function followTrusses(lx, prev) {
  let placed = lx.placed;
  (lx.trusses || []).forEach((t) => {
    const o = prev && (prev.trusses || []).find((x) => x.id === t.id);
    if (!o || o === t) return;
    const mine = Object.entries(placed).filter(([, p]) => onTruss(p, t));
    if (!mine.length) return;
    const set = (k, patch) => { if (placed === lx.placed) placed = { ...placed }; placed[k] = { ...placed[k], ...patch }; };
    if (isLinear(t) && t.len < o.len) {
      const a = (trussAngle(t) * Math.PI) / 180, along = mine.map(([k, p]) => [k, (p.x - t.x) * Math.cos(a) + (p.y - t.y) * Math.sin(a)]);
      const far = Math.max(...along.map((z) => z[1]));
      if (far > t.len + 0.01) { const f = Math.max(0, t.len - 0.1) / far; along.forEach(([k, s]) => { const s2 = s * f; set(k, { x: r2(t.x + Math.cos(a) * s2), y: r2(t.y + Math.sin(a) * s2) }); }); }
    }
    if (trussKind(t) === 'circle' && t.len !== o.len && o.len > 0) mine.forEach(([k, p]) => set(k, { x: r2(t.x + ((p.x - t.x) * t.len) / o.len), y: r2(t.y + ((p.y - t.y) * t.len) / o.len) }));
    const T = Number(t.trim ?? 6), O = Number(o.trim ?? 6);
    if (trussKind(t) === 'tower' && T !== O && O > 0) mine.forEach(([k, p]) => { if (p.h !== undefined && p.h !== '') set(k, { h: r2(Math.max(0.3, Math.min(T - 0.1, T < O ? (p.h * T) / O : p.h))) }); });
  });
  return placed === lx.placed ? lx : { ...lx, placed };
}

/** Lights on a tower go one under the other, from the top down (never two at the same height). */
export function stackTowers(lx) {
  let placed = lx.placed;
  (lx.trusses || []).filter((t) => trussKind(t) === 'tower').forEach((t) => {
    const mine = Object.keys(placed).filter((k) => onTruss(placed[k], t)), used = [], loose = [];
    mine.forEach((k) => { const h = Number(placed[k].h); if (placed[k].h !== undefined && placed[k].h !== '' && Number.isFinite(h) && !used.some((u) => Math.abs(u - h) < 0.15)) used.push(h); else loose.push(k); });
    if (!loose.length) return;
    const top = Math.max(0.4, Number(t.trim ?? 4) - 0.2), gap = Math.min(0.55, Math.max(0.2, (top - 0.4) / Math.max(1, mine.length - 1)));
    placed = { ...placed };
    if (used.length && top - gap * (mine.length - 1) < 0.35) { mine.forEach((k, i) => { placed[k] = { ...placed[k], h: r2(Math.max(0.3, top - gap * i)) }; }); return; }
    loose.forEach((k) => { let h = top; while (h > 0.35 && used.some((u) => Math.abs(u - h) < gap - 0.05)) h -= gap; h = r2(Math.max(0.3, h)); used.push(h); placed[k] = { ...placed[k], h }; });
  });
  return placed === lx.placed ? lx : { ...lx, placed };
}

/** The stage went up or down: floor lights on it and booms standing on it go with it. */
export function liftWithStage(p, d) {
  const st = stageRect(p.venue); if (!st || !d) return p;
  const on = (q) => { const o = rotPt(q.x, q.y, st.cx, st.cy, -st.rot); return o.x >= st.x - 0.05 && o.x <= st.x + st.w + 0.05 && o.y >= st.y - 0.05 && o.y <= st.front + 0.05; };
  const booms = new Set(p.lx.trusses.filter((t) => t.boom && on(t)).map((t) => t.id));
  const placed = Object.fromEntries(Object.entries(p.lx.placed).map(([k, q]) => [k, q.h !== undefined && q.h !== '' && ((q.pos === 'Floor' && on(q)) || booms.has(q.tid)) ? { ...q, h: r2(Math.max(0.2, Number(q.h) + d)) } : q]));
  return { ...p, lx: { ...p.lx, placed, trusses: booms.size ? p.lx.trusses.map((t) => (booms.has(t.id) ? { ...t, trim: r1(Number(t.trim) + d) } : t)) : p.lx.trusses } };
}

/** The stage changed size: steps that stood at its edge move out (or in) with that edge. */
export function stepsWithStage(p, prev) {
  const a = stageRect(prev.venue), b = stageRect(p.venue);
  if (!a || !b) return p;
  const map = (v, lo, size, lo2, size2) => (v <= lo ? v - lo + lo2 : v >= lo + size ? v - (lo + size) + lo2 + size2 : lo2 + ((v - lo) / (size || 1)) * size2);
  let hit = false;
  const items = p.items.map((i) => {
    if (i.type !== 'steps') return i;
    const at = snapSteps(prev.venue, i, i.x, i.y);
    if (!at || Math.hypot(at.x - i.x, at.y - i.y) > 0.4) return i; // stands somewhere else on purpose
    const q = rotPt(i.x, i.y, a.cx, a.cy, -a.rot);
    const o = rotPt(map(q.x, a.x, a.w, b.x, b.w), map(q.y, a.y, a.h, b.y, b.h), b.cx, b.cy, b.rot);
    const s = snapSteps(p.venue, i, o.x, o.y);
    if (!s) return i;
    hit = true; return { ...i, ...s };
  });
  return hit ? { ...p, items } : p;
}

/** Does the stage (with its runway) fit inside the room? */
export function stageFits(venue) {
  const st = stageRect(venue); if (!st) return true;
  const s = venue.stage || {}, poly = roomPolygon(venue), front = st.front + (s.shape === 'T' ? Number(s.runD) || 0 : 0);
  const mx = venue.width / 2, my = venue.length / 2, e = 0.02;
  return [[st.x, st.y], [st.x + st.w, st.y], [st.x + st.w, st.front], [st.x, st.front], [st.cx, front]].every(([x, y]) => {
    const q = rotPt(x, y, st.cx, st.cy, st.rot);
    return pointInPolygon(q.x + Math.sign(mx - q.x) * e, q.y + Math.sign(my - q.y) * e, poly);
  });
}
/** The biggest stage of this shape that fits, back in the middle of the top wall. */
export function fitStage(venue) {
  const s = { ...venue.stage, preset: 'custom', rot: 0 }; delete s.x; delete s.y;
  const W = Math.floor(venue.width * 10) / 10, L = Math.floor((venue.length - 1) * 10) / 10;
  s.w = Math.min(s.w, s.shape === 'round' ? Math.min(W, L) : W);
  if (s.shape !== 'round') s.d = Math.min(s.d, L);
  if (s.shape === 'T') { s.runW = Math.min(s.runW, s.w); s.runD = Math.min(s.runD, Math.max(0.5, venue.length - s.d - 0.5)); }
  return { ...venue, stage: s };
}

const SIZE = ['w', 'd', 'shape', 'runW', 'runD', 'runX'];
/** Run after every change (prev = null when a project is opened). */
export function tidyProject(prev, next) {
  if (!next || next === prev) return next;
  let p = next;
  if (prev && prev.id === next.id) {
    const a = prev.venue.stage || {}, b = p.venue.stage || {};
    if (a !== b && SIZE.some((k) => a[k] !== b[k])) p = stepsWithStage(p, prev);
    const d = stageHOf(p) - stageHOf(prev);
    if (d) p = liftWithStage(p, d);
  }
  if (!prev || p.lx.placed !== prev.lx.placed || p.lx.trusses !== prev.lx.trusses) {
    let lx = linkLights(p.lx, prev && prev.lx);
    if (prev) lx = followTrusses(lx, prev.lx);
    lx = stackTowers(lx);
    if (lx !== p.lx) p = { ...p, lx };
  }
  return p;
}

/** What hangs on a truss: { kg, missing (lights with no weight filled in), limit, over }. */
export function trussLoad(t, fixtures) {
  const on = fixtures.filter((f) => f.placed && onTruss(f.placed, t));
  const kg = r1(on.reduce((a, f) => a + (Number(f.weight) || 0), 0)), limit = Number(t.limit) || 0;
  return { n: on.length, kg, missing: on.filter((f) => !Number(f.weight)).length, limit, over: limit > 0 && kg > limit };
}
