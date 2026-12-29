// Smart items: every thing knows its job. When it is dropped (or dragged) it goes where it would really go on a show
// and turns the right way, so you don't have to set each one by hand.
// All pure functions: they look at the room, the stage and what is already there, and say where / how it should stand.
import { roomPolygon, stageRect, rotPt, faceRot } from './project.js';
import { itemType, toItemLocal, snapToTable } from './items.js';
import { onTruss, nearTruss, trussAngle, trussKind } from './truss.js';
import { tvMountFor } from './led.js';

const r2 = (n) => Math.round(n * 100) / 100;
const r1 = (n) => Math.round(n * 10) / 10;
const clamp = (v, a, b) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)));
const norm = (d) => ((Math.round(d) % 360) + 360) % 360;
const near = (a, x, y) => Math.hypot(a.x - x, a.y - y);

/** The stage and where a point is around it. Points are in the stage's own frame (as if it was not turned). */
export function stageZone(venue, x, y) {
  const st = stageRect(venue);
  if (!st) return null;
  const p = rotPt(x, y, st.cx, st.cy, -st.rot);
  const over = st.x + st.w, inW = p.x >= st.x - 0.01 && p.x <= over + 0.01;
  const v = venue.stage || {};
  const onRunway = v.shape === 'T' && v.runD > 0 && p.y > st.front && p.y <= st.front + Number(v.runD) && Math.abs(p.x - (st.cx + (Number(v.runX) || 0))) <= (Number(v.runW) || 2) / 2;
  const on = v.shape === 'round' ? Math.hypot(p.x - st.cx, p.y - st.cy) <= st.w / 2 : (inW && p.y >= st.y - 0.01 && p.y <= st.front + 0.01) || onRunway;
  const zone = on ? 'stage' : p.y > st.front ? (inW && p.y < st.front + 2.5 ? 'lip' : 'room') : p.y < st.y ? 'behind' : 'wing';
  const back = (q) => { const o = rotPt(q.x, q.y, st.cx, st.cy, st.rot); return { x: r2(o.x), y: r2(o.y) }; };
  return { st, p, zone, back, side: clamp((p.x - st.cx) / (st.w / 2 || 1), -1.5, 1.5), end: (venue.length || 20) };
}
/** Turn to look straight out at the audience, or straight at the stage (plan degrees). */
export const outRot = (venue) => { const st = stageRect(venue); return norm(st ? st.rot : 0); };

/** The nearest wall: where a thing `depth` deep stands with its back to it (gap = space behind), and its turn. */
export function snapToWall(venue, x, y, depth, reach = 1.5, gap = 0.03, width = 0.5) {
  const poly = roomPolygon(venue);
  const n = poly.length;
  let area = 0; poly.forEach((a, i) => { const b = poly[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; });
  let best = null;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % n], L = Math.hypot(x2 - x1, y2 - y1);
    if (L < 0.3) continue;
    const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
    const inx = area > 0 ? -uy : uy, iny = area > 0 ? ux : -ux; // points into the room
    const t = clamp((x - x1) * ux + (y - y1) * uy, Math.min(width / 2, L / 2), Math.max(L - width / 2, L / 2));
    const wx = x1 + ux * t, wy = y1 + uy * t;
    const off = (x - wx) * inx + (y - wy) * iny, d = Math.hypot(x - wx, y - wy);
    const from = Math.max(0, Math.abs(off) - depth / 2);
    if ((off < 0 ? d : from) > reach || Math.abs((x - wx) * ux + (y - wy) * uy) > reach) continue;
    if (!best || d < best.d) best = { d, wx, wy, x: r2(wx + inx * (depth / 2 + gap)), y: r2(wy + iny * (depth / 2 + gap)), rot: norm((Math.atan2(-inx, iny) * 180) / Math.PI) };
  }
  return best;
}

// ---------- Lights ----------
const BAR = 'LED Bar', FX = 'Haze / Smoke / Effect';
const isBeam = (t) => t === 'Moving Head Beam' || t === 'Moving Head Hybrid';
const toAudience = (t) => t === 'Blinder' || t === 'Strobe';

/** Where a light goes: on the closest truss (beside the lights already there), else on the floor / stage. */
export function smartLight(type, x, y, { venue, trusses = [], placed = {}, reach = 1.2 } = {}) {
  if (y < 0) return { x: r1(x), y: r1(y), rot: 0, pos: 'Floor' };
  let best = null;
  if (type !== FX) for (const t of trusses) { const q = nearTruss(t, x, y, reach); if (q) { const d = near(q, x, y); if (!best || d < best.d) best = { d, t, q }; } }
  if (best) {
    const { t, q } = best;
    let at = q;
    if (trussKind(t) === 'straight' || trussKind(t) === 'goalpost') { // never two lights in the same clamp
      const a = (trussAngle(t) * Math.PI) / 180, s0 = (q.x - t.x) * Math.cos(a) + (q.y - t.y) * Math.sin(a);
      const need = type === BAR ? 1.1 : 0.5, others = Object.values(placed).filter((p) => onTruss(p, t));
      const spot = (s) => ({ x: r1(t.x + Math.cos(a) * s), y: r1(t.y + Math.sin(a) * s) });
      for (let k = 0; k < 80; k++) {
        const s = s0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.25;
        if (s < 0 || s > t.len) continue;
        const c = spot(s);
        if (!others.some((p) => near(p, c.x, c.y) < need - 0.06)) { at = c; break; }
      }
    }
    return { x: at.x, y: at.y, rot: type === BAR && trussKind(t) !== 'circle' && trussKind(t) !== 'tower' ? norm(trussAngle(t)) : 0, pos: t.name };
  }
  const w = venue && snapToWall(venue, x, y, 0.3, 0.8, 0.12, 0.4);
  const z = venue && stageZone(venue, x, y);
  if (w && type !== FX && !(z && z.zone === 'stage')) return { x: r1(w.x), y: r1(w.y), rot: type === BAR ? w.rot : 0, pos: 'Floor' };
  return { x: r1(x), y: r1(y), rot: type === BAR ? outRot(venue) : 0, pos: 'Floor' };
}

/**
 * Where a light points before anyone focuses it: front light on the stage, back light and beams out over the
 * audience, floor beams fanning up, uplights up their wall. Returns { ax, ay, az } (az = undefined → the floor / stage).
 */
export function smartAim(f, venue) {
  const p = f.placed || { x: 0, y: 0 }, t = f.type;
  const W = Number(venue && venue.width) || 30, L = Number(venue && venue.length) || 20;
  const floor = p.pos === 'Floor';
  const done = (ax, ay, az) => ({ ax: r1(clamp(ax, 0.2, W - 0.2)), ay: r1(clamp(ay, 0.2, L - 0.2)), az });
  const z = venue && venue.stage && venue.width && p.y >= 0 ? stageZone(venue, p.x, p.y) : null;
  const out = (ax, ay, az) => { const q = z.back({ x: ax, y: ay }); return done(q.x, q.y, az); };
  if (floor && venue && venue.width && !(z && z.zone === 'stage') && !isBeam(t)) { // uplighter: up the wall it stands at
    const w = snapToWall(venue, p.x, p.y, 0.3, 0.6);
    if (w) return { ax: r1(w.wx), ay: r1(w.wy), az: 2.4 };
  }
  if (!z) return floor ? { ax: p.x, ay: p.y, az: 50 } : { ax: p.x, ay: r1(clamp(Math.max(p.y, 0) + 5, 0.5, Math.max(1, L - 0.5))), az: undefined };
  const { st, side } = z, px = z.p.x, py = z.p.y, front = st.front, mid = (st.y + front) / 2;
  const onStageX = clamp(st.cx + (px - st.cx) * 0.8, st.x + 0.5, st.x + st.w - 0.5);
  if (t === 'Followspot') return out(st.cx, mid + st.h * 0.15);
  if (floor) {
    if (isBeam(t) || t === 'Moving Head Spot' || toAudience(t)) return toAudience(t) ? out(px, py + 6, 1.6) : out(px + side * 2.5, py + 2, 7);
    if (z.zone === 'lip' || z.zone === 'room') return py - front < 8 ? out(onStageX, mid, 1.6) : out(px, py + 0.1, 50);
    if (z.zone === 'wing') return out(st.cx, clamp(py, st.y + 0.5, front - 0.5), 1.6); // side light across the stage
    return out(px + side * 1.5, py + 2, 7);
  }
  if (py <= front + 0.5) { // over the stage
    if (isBeam(t)) return out(px + side * 3, front + 4);
    if (toAudience(t)) return out(px, front + 6);
    if (t === 'Moving Head Spot' || t === 'Moving Head Profile') return out(onStageX, clamp(py + 2.5, st.y + 0.5, front - 0.5));
    return out(px, clamp(py + 1.5, st.y + 0.5, front - 0.4)); // washes, PARs and bars: the stage below them
  }
  if (isBeam(t)) return out(px + side * 2, py - 2);
  if (toAudience(t)) return out(px, py + 3);
  if (t === BAR) return out(px, py + 0.5);
  return out(onStageX, mid); // front light
}

// ---------- Sound ----------
const PERFORMER = (i) => { const T = itemType(i.type); return (T.person && T.person.role !== 'guest') || ['drumkit', 'keys', 'micstand', 'rostrum', 'djbooth'].includes(i.type); };
const soundRot = (x, y, tx, ty) => faceRot(x, y, tx, ty, false, -1);

/** A speaker by its type: { x, y, rot, mount, height, note }. */
export function smartSpeaker(type, x, y, { venue, items = [], sound = [], typeOf = () => '', ceiling = 6 } = {}) {
  const z = stageZone(venue, x, y);
  const out = norm(-outRot(venue)); // straight at the audience (sound turns the other way round)
  const put = (o) => ({ x: r2(x), y: r2(y), rot: out, mount: 'ground', height: '', note: 'faces the audience', ...o });
  const toe = (tx, ty, max = 25) => { let d = soundRot(x, y, tx, ty) - out; d = ((d + 540) % 360) - 180; return norm(out + clamp(d, -max, max)); };
  const aud = z ? z.back({ x: z.st.cx, y: z.st.front + Math.max(4, (z.end - z.st.front) * 0.6) }) : { x: (venue.width || 20) / 2, y: (venue.length || 20) * 0.7 };
  if (type === 'Line array') return put({ mount: 'flown', height: r1(Math.max(3, Math.min(8, ceiling - 0.6))), note: 'flown, faces the audience' });
  if (type === 'Subwoofer') {
    if (z && z.zone === 'stage' && z.st.front - z.p.y < 1.5 && venue.stage.shape !== 'round') return put({ ...z.back({ x: z.p.x, y: z.st.front + 0.45 }), note: 'on the floor, faces the audience' });
    return put({ note: 'on the floor, faces the audience' });
  }
  if (type === 'Point source top') {
    const sub = sound.filter((s) => s.kind === 'speaker' && typeOf(s) === 'Subwoofer' && near(s, x, y) < 0.9).sort((a, b) => near(a, x, y) - near(b, x, y))[0];
    if (sub) return put({ x: sub.x, y: sub.y, rot: toe(aud.x, aud.y), mount: 'sub', note: 'on a pole on the sub' });
    return put({ rot: toe(aud.x, aud.y), mount: 'stand', note: 'on a stand, faces the audience' });
  }
  if (type === 'Delay') return put({ mount: 'stand', note: 'on a stand, faces away from the stage' });
  if (type === 'Front fill') {
    if (z && (z.zone === 'lip' || (z.zone === 'stage' && z.st.front - z.p.y < 2)) && venue.stage.shape !== 'round') return put({ ...z.back({ x: z.p.x, y: z.st.front - 0.25 }), note: 'on the stage edge, faces the front rows' });
    return put({});
  }
  if (type === 'Drum fill') {
    const kit = items.filter((i) => i.type === 'drumkit').sort((a, b) => near(a, x, y) - near(b, x, y))[0];
    if (kit) return put({ rot: soundRot(x, y, kit.x, kit.y), note: 'faces the drummer' });
  }
  if (type === 'Side fill' && z) { const c = z.back({ x: z.st.cx, y: clamp(z.p.y, z.st.y, z.st.front) }); return put({ rot: soundRot(x, y, c.x, c.y), note: 'faces across the stage' }); }
  if (type === 'Wedge monitor' || type === 'Drum fill') {
    let q = { x, y };
    if (z && z.zone === 'lip' && z.p.y - z.st.front < 1.2 && venue.stage.shape !== 'round') q = z.back({ x: z.p.x, y: z.st.front - 0.35 }); // on the stage lip
    const who = [...items.filter(PERFORMER), ...sound.filter((s) => s.kind === 'mic')].filter((i) => near(i, q.x, q.y) > 0.15 && near(i, q.x, q.y) < 4).sort((a, b) => near(a, q.x, q.y) - near(b, q.x, q.y))[0];
    return put({ x: r2(q.x), y: r2(q.y), rot: who ? soundRot(q.x, q.y, who.x, who.y) : norm(out + 180), note: who ? 'faces the performer' : 'faces upstage, to the performers' });
  }
  return put({});
}

/** A mic, stage box or amp rack. */
export function smartSound(kind, x, y, { venue, items = [] } = {}) {
  const z = stageZone(venue, x, y), out = norm(-outRot(venue));
  if (kind === 'mic') { // in front of the nearest singer / speaker
    const who = items.filter((i) => { const T = itemType(i.type); return T.person && T.person.role !== 'guest' && near(i, x, y) < 1.2; }).sort((a, b) => near(a, x, y) - near(b, x, y))[0];
    if (who) { const a = (outRot(venue) * Math.PI) / 180; return { x: r2(who.x - Math.sin(a) * 0.4), y: r2(who.y + Math.cos(a) * 0.4), rot: norm(out + 180), note: 'in front of the performer' }; }
    return { x, y, rot: norm(out + 180), note: '' };
  }
  if (kind === 'stagebox' && z && z.zone === 'stage' && venue.stage.shape !== 'round') { // out of sight at the side
    const left = z.p.x < z.st.cx, d = left ? z.p.x - z.st.x : z.st.x + z.st.w - z.p.x;
    if (d < 2) return { ...z.back({ x: left ? z.st.x + 0.4 : z.st.x + z.st.w - 0.4, y: z.p.y }), rot: out, note: 'at the side of the stage' };
  }
  return { x, y, rot: out, note: '' };
}

// ---------- LED walls and TVs ----------
/** An LED wall: the size, place and turn it would have there. panel = { panelW, panelH } in mm. */
export function smartWall(panel, x, y, { venue, ceiling = 6, stageH = 1 } = {}) {
  const pw = (Number(panel && panel.panelW) || 500) / 1000, ph = (Number(panel && panel.panelH) || 500) / 1000;
  const size = (w, maxH) => { const cols = Math.max(1, Math.round(w / pw)); const rows = Math.max(1, Math.min(Math.round((cols * pw * 9) / 16 / ph), Math.floor(maxH / ph))); return { cols, rows }; };
  const z = stageZone(venue, x, y), rot = outRot(venue);
  if (!z) return { x: r1(x), y: r1(y), rot, mount: 'ground', ...size(4, ceiling - 1), note: 'faces the audience' };
  if (z.zone === 'stage' || z.zone === 'behind') {
    const s = size(z.st.w * 0.6, ceiling - stageH - 0.5), w = s.cols * pw;
    const cx = Math.abs(z.p.x - z.st.cx) < 1.5 ? z.st.cx : clamp(z.p.x, z.st.x + w / 2, z.st.x + z.st.w - w / 2);
    const cy = z.p.y < (z.st.y + z.st.front) / 2 ? z.st.y + 0.6 : z.p.y; // at the back of the stage
    return { ...z.back({ x: cx, y: cy }), rot, mount: 'ground', ...s, note: 'at the back of the stage, sized to it' };
  }
  if (z.zone === 'wing' || (z.zone === 'room' && z.p.y < z.st.front + 4)) return { x: r1(x), y: r1(y), rot: norm(rot + (z.p.x < z.st.cx ? -12 : 12)), mount: 'flown', elev: r1(clamp(stageH + 0.8, 1, Math.max(1, ceiling - 3))), ...size(4, ceiling - 2.5), note: 'side screen, turned in to the audience' };
  return { x: r1(x), y: r1(y), rot, mount: 'ground', ...size(3, ceiling - 1), note: 'faces the audience' };
}

/** A TV: a monitor for the performers at the stage edge, a screen for the audience anywhere else. */
export function smartTv(x, y, { venue } = {}) {
  const z = stageZone(venue, x, y), out = outRot(venue);
  if (z && (z.zone === 'lip' || (z.zone === 'stage' && z.st.front - z.p.y < 1.5))) {
    const aim = z.back({ x: z.st.cx + (z.p.x - z.st.cx) * 0.6, y: (z.st.y + z.st.front) / 2 });
    return { x: r2(x), y: r2(y), rot: faceRot(x, y, aim.x, aim.y), use: 'DSM', mount: 'Floor wedge', note: 'faces the performers' };
  }
  const w = snapToWall(venue, x, y, 0.1, 0.8, 0.03, 1.5);
  if (w && !(z && z.zone === 'stage')) return { x: w.x, y: w.y, rot: w.rot, use: 'Side screen', mount: 'Wall', note: 'on the wall, faces the room' };
  const side = z && z.p.y < z.st.front + 6 && Math.abs(z.p.x - z.st.cx) > z.st.w / 2 ? (z.p.x < z.st.cx ? -20 : 20) : 0;
  return { x: r2(x), y: r2(y), rot: norm(out + side), use: 'Side screen', mount: tvMountFor('Side screen'), note: 'faces the audience' };
}

// ---------- Furniture, people, backline ----------
// back to the wall when dropped near one: [reach, space behind]
const WALL_BACK = { bar: [1.6, 0.95], buffet: [1.0, 0.05], registration: [1.6, 0.95], backdrop: [1.5, 0.15], flightcase: [0.8, 0.05], drape: [0.8, 0.1], power13: [1.0, 0], power3p: [1.0, 0], crewtable: [0.7, 0.05], flowers: [0.5, 0.1] };
const FACE_OUT = ['rostrum', 'drumkit', 'drumriser', 'riser', 'runway', 'djbooth', 'gtramp', 'bassamp', 'micstand', 'gtrstand', 'dibox', 'scaffold', 'dancefloor', 'backdrop'];
const CENTRE = ['dancefloor', 'djbooth', 'drumriser', 'runway', 'roundstage', 'backdrop'];

/**
 * How an item stands at (x, y): { x, y, rot, note }. rot undefined = leave it as it is.
 * it = { id, type, w, h, rot }, reach scales how far it will jump (1 = when dropped from the Library).
 */
export function smartItem(it, x, y, { venue, items = [], sound = [], reach = 1 } = {}) {
  const T = itemType(it.type), z = stageZone(venue, x, y), out = outRot(venue);
  const others = items.filter((i) => i.id !== it.id);
  const closest = (test, max) => others.filter((i) => test(i) && near(i, x, y) <= max).sort((a, b) => near(a, x, y) - near(b, x, y))[0];
  const dir = (deg) => { const a = (deg * Math.PI) / 180; return { x: -Math.sin(a), y: Math.cos(a) }; }; // the way a thing turned `deg` looks
  const stageR = () => (z ? faceRot(x, y, ...(({ x: a, y: b }) => [a, b])(z.back({ x: z.st.cx, y: (z.st.y + z.st.front) / 2 }))) : 0);

  if (T.shape === 'chair') { // tuck in at the table it is next to
    const t = others.filter((i) => ['ibm', 'oblong', 'roundtable', 'crewtable', 'fohtable', 'cake', 'registration'].includes(i.type)).map((i) => {
      const p = toItemLocal(i, x, y), a = ((Number(i.rot) || 0) * Math.PI) / 180;
      let q, u; // the spot in the table's frame, and the way to the table
      if (itemType(i.type).round) { const d = Math.hypot(p.x, p.y) || 1; u = { x: -p.x / d, y: -p.y / d }; q = { x: (p.x / d) * (i.w / 2 + 0.2), y: (p.y / d) * (i.w / 2 + 0.2) }; } else {
        const ox = Math.abs(p.x) - i.w / 2, oy = Math.abs(p.y) - i.h / 2;
        if (oy >= ox) { const s = p.y >= 0 ? 1 : -1; q = { x: clamp(p.x, -i.w / 2 + 0.25, i.w / 2 - 0.25), y: s * (i.h / 2 + 0.2) }; u = { x: 0, y: -s }; } else { const s = p.x >= 0 ? 1 : -1; q = { x: s * (i.w / 2 + 0.2), y: clamp(p.y, -i.h / 2, i.h / 2) }; u = { x: -s, y: 0 }; }
      }
      const X = i.x + q.x * Math.cos(a) - q.y * Math.sin(a), Y = i.y + q.x * Math.sin(a) + q.y * Math.cos(a);
      const ux = u.x * Math.cos(a) - u.y * Math.sin(a), uy = u.x * Math.sin(a) + u.y * Math.cos(a);
      return { x: r2(X), y: r2(Y), rot: norm((Math.atan2(-ux, uy) * 180) / Math.PI), d: Math.hypot(X - x, Y - y) };
    }).filter((o) => o.d <= 0.9 * reach).sort((a, b) => a.d - b.d)[0];
    if (t) return { x: t.x, y: t.y, rot: t.rot, note: 'at the table' };
    return { x, y, rot: stageR(), note: 'faces the stage' };
  }

  if (T.person && T.person.role !== 'guest') { // performers look at the audience, behind the lectern or their mic
    const lectern = T.person.role !== 'singer' && closest((i) => i.type === 'rostrum', 1.3 * reach);
    const mic = !lectern && [...others.filter((i) => i.type === 'micstand'), ...sound.filter((s) => s.kind === 'mic')].filter((i) => near(i, x, y) <= 1.1 * reach).sort((a, b) => near(a, x, y) - near(b, x, y))[0];
    if (lectern) { const v = dir(Number(lectern.rot) || 0); return { x: r2(lectern.x - v.x * 0.55), y: r2(lectern.y - v.y * 0.55), rot: norm(Number(lectern.rot) || 0), note: 'behind the lectern' }; }
    if (mic) { const v = dir(out); return { x: r2(mic.x - v.x * 0.4), y: r2(mic.y - v.y * 0.4), rot: out, note: 'at the mic' }; }
    return { x, y, rot: out, note: 'faces the audience' };
  }

  if (it.type === 'drumkit') {
    const rs = closest((i) => i.type === 'drumriser' || (i.type === 'riser' && i.w >= 1.8 && i.h >= 1.5), 1.6 * reach);
    if (rs) return { x: rs.x, y: rs.y, rot: norm(Number(rs.rot) || 0), note: 'on the riser, faces the audience' };
  }
  if (it.type === 'keys') return { x, y, rot: norm(out + (z && Math.abs(z.side) > 0.3 ? -Math.sign(z.side) * -30 : 0)), note: 'faces the audience, turned in' };

  if (it.type === 'carpet') { // runs from the door into the room
    const door = closest((i) => i.type === 'door', (it.h / 2 + 2) * reach);
    if (door) { const v = dir(Number(door.rot) || 0); return { x: r2(door.x - v.x * (it.h / 2 + 0.1)), y: r2(door.y - v.y * (it.h / 2 + 0.1)), rot: norm((Number(door.rot) || 0)), note: 'from the door into the room' }; }
    return { x, y };
  }

  const wb = WALL_BACK[it.type];
  if (wb && !(z && z.zone === 'stage')) {
    const w = snapToWall(venue, x, y, it.h, wb[0] * reach, wb[1], it.w);
    if (w) return { x: w.x, y: w.y, rot: w.rot, note: wb[1] > 0.5 ? 'back to the wall, with room to stand behind' : 'against the wall' };
  }
  if (it.type === 'registration') {
    const door = closest((i) => i.type === 'door', 15);
    return { x, y, rot: door ? norm(Math.round(faceRot(x, y, door.x, door.y) / 90) * 90) : out, note: door ? 'faces the door' : '' };
  }
  if (it.type === 'bar') return { x, y, rot: faceRot(x, y, (venue.width || 20) / 2, (venue.length || 20) / 2), note: 'faces the room' };

  let q = { x, y };
  if (CENTRE.includes(it.type) && z && Math.abs(z.p.x - z.st.cx) < 0.6 * reach) q = z.back({ x: z.st.cx, y: z.p.y }); // onto the centre line
  if (T.face) return { ...q, rot: T.face === 'operator' ? out : stageR(), note: 'faces the stage' };
  if (FACE_OUT.includes(it.type)) return { ...q, rot: out, note: ['rostrum', 'drumkit', 'djbooth', 'gtramp', 'bassamp'].includes(it.type) ? 'faces the audience' : '' };
  return q;
}

/** Utilities: hoists on the truss, wall things on the wall, network and comms on a table. */
export function smartUtil(type, x, y, { venue, trusses = [], items = [], w = 0.4, h = 0.4, reach = 1 } = {}) {
  if (type === 'motor' || type === 'hangpoint') {
    const q = trusses.filter((t) => trussKind(t) !== 'tower').map((t) => ({ t, p: nearTruss(t, x, y, 1.2 * reach) })).filter((o) => o.p).sort((a, b) => near(a.p, x, y) - near(b.p, x, y))[0];
    return q ? { x: q.p.x, y: q.p.y, note: `over ${q.t.name}` } : { x, y };
  }
  if (type === 'intercom' || type === 'switch') { const t = snapToTable(items, x, y, w, h, null, 0.5 * reach); return t ? { x: t.x, y: t.y, rot: norm(Number(t.table.rot) || 0), note: 'on the table' } : { x, y }; }
  if (['db', 'extinguisher', 'exit', 'wifi'].includes(type)) { const s = snapToWall(venue, x, y, h, 1.2 * reach, 0.02, w); return s ? { x: s.x, y: s.y, rot: s.rot, note: 'on the wall' } : { x, y }; }
  return { x, y };
}
