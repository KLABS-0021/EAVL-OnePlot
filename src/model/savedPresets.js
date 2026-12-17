// Your own light presets: save the rig you built (trusses, lights, positions, focus and colours)
// and use it again on another job. Positions are kept relative to the stage (its centre line and
// its front edge), so the rig fits a bigger or smaller stage: things over the stage stretch with it,
// things beside or in front of it keep their distance from its edges.
import { stageRect, rotPt } from './project.js';
import { trussAngle, trussKind } from './truss.js';
import { rigSummary } from './presets.js';

const r1 = (n) => Math.round(n * 100) / 100;
const FALLBACK = (venue) => ({ x: venue.width / 2 - 6, y: 0, w: 12, h: 6, front: 6, rot: 0, cx: venue.width / 2, cy: 3 });

/** Which list a rig belongs in: flown (hung truss), vertical (towers / goalposts) or floor (no truss). */
export function guessMount(trusses) {
  if (!trusses.length) return 'floor';
  return trusses.every((t) => ['tower', 'goalpost'].includes(trussKind(t))) ? 'vertical' : 'flown';
}

/** Turn the current rig into a preset record (plain JSON, no ids from this project). */
export function snapshotRig(lx, venue, meta = {}) {
  const st = stageRect(venue) || FALLBACK(venue);
  // work in the stage's own frame: undo its turn, then measure from the centre line and the front edge
  const rel = (x, y) => { const q = st.rot ? rotPt(x, y, st.cx, st.cy, -st.rot) : { x, y }; return { dx: r1(q.x - st.cx), dy: r1(q.y - st.front) }; };
  const gi = Object.fromEntries(lx.groups.map((g, k) => [g.id, k]));
  const minFid = Math.min(...lx.groups.map((g) => g.fid || 101), 101);
  const trusses = lx.trusses.map((t) => {
    const k = trussKind(t);
    const a = rel(t.x, t.y);
    const out = { kind: k, name: t.name, trim: t.trim, len: t.len, a, ...(t.boom ? { boom: true } : {}), ...(t.side ? { side: true } : {}), ...(t.aud ? { aud: true } : {}) };
    if (k === 'straight' || k === 'goalpost') {
      const ang = (trussAngle(t) * Math.PI) / 180;
      out.b = rel(t.x + Math.cos(ang) * t.len, t.y + Math.sin(ang) * t.len);
    }
    return out;
  });
  const lights = [];
  Object.entries(lx.placed || {}).forEach(([key, p]) => {
    const [gid, i] = key.split(':');
    if (gi[gid] === undefined) return;
    const s = (lx.show && lx.show.state && lx.show.state[key]) || {};
    const { ax, ay, ...look } = s;
    lights.push({ g: gi[gid], i: Number(i), at: rel(p.x, p.y), rot: r1((Number(p.rot) || 0) - (st.rot || 0)), pos: p.pos, ...(p.h ? { h: p.h } : {}),
      look, ...(Number.isFinite(ax) ? { aim: rel(ax, ay) } : {}) });
  });
  return {
    v: 1,
    name: meta.name || 'My preset',
    note: meta.note || '',
    mount: meta.mount || guessMount(lx.trusses),
    room: meta.room || 'Saved',
    stage: { w: r1(st.w), d: r1(st.h) },
    groups: lx.groups.map((g) => ({ lib: g.lib, mode: g.mode || 0, qty: g.qty, prefix: g.prefix, fidOff: (g.fid || 101) - minFid, u: g.u || 1 })),
    trusses,
    lights,
    move: (lx.show && lx.show.move) || null,
    created: new Date().toISOString(),
  };
}

/** Lights in a saved preset, counted. */
export const savedCount = (rec) => (rec.groups || []).reduce((a, g) => a + (g.qty || 0), 0);

/** Fit a saved preset onto this venue's stage. Same result shape as buildRig, plus the models it could not find. */
export function placeSaved(rec, { venue, library = [], idBase = 'my', fidStart = 101 }) {
  const st = stageRect(venue) || FALLBACK(venue);
  const W = venue.width, L = venue.length;
  const sw = rec.stage && rec.stage.w ? rec.stage.w : st.w, sd = rec.stage && rec.stage.d ? rec.stage.d : st.h;
  const hw = sw / 2, nhw = st.w / 2;
  const mapX = (dx) => (Math.abs(dx) <= hw ? (dx * nhw) / hw : Math.sign(dx) * (Math.abs(dx) - hw + nhw));
  const mapY = (dy) => (dy > 0 ? dy : -dy <= sd ? (dy * st.h) / sd : -(st.h + (-dy - sd)));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const abs = (q) => {
    if (!q) return null;
    let x = st.cx + mapX(q.dx), y = st.front + mapY(q.dy);
    if (st.rot) { const p = rotPt(x, y, st.cx, st.cy, st.rot); x = p.x; y = p.y; }
    return { x: r1(clamp(x, 0.3, W - 0.3)), y: r1(clamp(y, 0.3, L - 0.3)) };
  };
  const missing = [];
  const groups = [], gmap = {};
  (rec.groups || []).forEach((g, k) => {
    if (!library.some((l) => l.id === g.lib)) { if (!missing.includes(g.lib)) missing.push(g.lib); return; }
    const ng = { id: `${idBase}_g${k + 1}`, lib: g.lib, mode: g.mode || 0, qty: g.qty, prefix: g.prefix, fid: fidStart + (g.fidOff || 0), u: g.u || 1, pos: '' };
    groups.push(ng); gmap[k] = ng;
  });
  const trusses = (rec.trusses || []).map((t, k) => {
    const a = abs(t.a);
    const out = { id: `${idBase}_t${k + 1}`, kind: t.kind, name: t.name, trim: t.trim, len: t.len, x: a.x, y: a.y, ...(t.boom ? { boom: true } : {}), ...(t.side ? { side: true } : {}), ...(t.aud ? { aud: true } : {}) };
    if (t.b) { // straight / goalpost: both ends follow the stage, so the truss stretches with it
      const b = abs(t.b);
      out.len = r1(Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)));
      out.angle = r1(((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 360) % 360);
      out.dir = Math.abs(out.angle % 180 - 90) < 1 ? 'v' : 'h';
    } else if (t.kind === 'circle') out.len = r1(Math.max(2, Math.min(t.len, Math.min(W, L) - 1)));
    return out;
  });
  const placed = {}, state = {};
  (rec.lights || []).forEach((p) => {
    const g = gmap[p.g];
    if (!g || p.i >= g.qty) return;
    const key = `${g.id}:${p.i}`, at = abs(p.at);
    placed[key] = { x: at.x, y: at.y, rot: r1(((p.rot || 0) + (st.rot || 0) + 360) % 360), pos: p.pos, ...(p.h ? { h: p.h } : {}) };
    const aim = abs(p.aim) || at;
    state[key] = { ...(p.look || {}), ax: aim.x, ay: aim.y };
  });
  return { trusses, groups, placed, state, move: rec.move || null, missing, summary: rigSummary(groups, trusses, library) };
}
