// Auto seating: fills the room with tables or chairs for the typed pax.
// Keeps clear of the stage, walls, and "blocking" items (pillars, console area, risers).
import { roomPolygon, pointInPolygon, stageRect, stageParts, partBox } from './project.js';
import { itemBox, itemType } from './items.js';

// Layouts. dx / dy = centre-to-centre spacing (across / front-to-back), size = table width (or diameter),
// depth = table depth, seats = people per table. sides: 2 = chairs on both long sides. arc = chairs only facing the stage.
export const LAYOUTS = {
  banquet: { kind: 'round', dx: 3.0, dy: 3.0, size: 1.8, seats: 10, clear: 0.6 },
  cabaret: { kind: 'round', dx: 3.0, dy: 3.0, size: 1.8, seats: 6, clear: 0.6, arc: true },
  longbanquet: { kind: 'desk', dx: 5.4, dy: 3.2, size: 4.8, depth: 1.0, seats: 16, clear: 0.6, sides: 2 },
  theatre: { kind: 'chair', dx: 0.55, dy: 0.95, size: 0.45, seats: 1, clear: 0.05 },
  classroom: { kind: 'desk', dx: 2.1, dy: 1.6, size: 1.8, depth: 0.6, seats: 3, clear: 0.2 },
  herringbone: { kind: 'desk', dx: 2.3, dy: 1.8, size: 1.8, depth: 0.6, seats: 3, clear: 0.25, angle: 20 },
  ushape: { kind: 'desk', size: 1.8, depth: 0.75, seats: 3, special: 'u' },
  boardroom: { kind: 'desk', size: 1.8, depth: 1.2, seats: 6, sides: 2, special: 'board' },
  cocktail: { kind: 'high', dx: 3.5, dy: 3.5, size: 0.8, seats: 10, clear: 0.4 },
};

const WALL_MARGIN = 1.5; // walkway along the walls

// The layout with your own spacing (Venue → Seating → Spacing) on top of the defaults.
export function layoutFor(venue) {
  const base = LAYOUTS[venue.seating];
  if (!base) return null;
  const o = (venue.seatOpts && venue.seatOpts[venue.seating]) || {};
  const pick = (k) => (Number(o[k]) > 0 || (k === 'aisle' && Number(o[k]) === 0) ? Number(o[k]) : undefined);
  return {
    ...base,
    size: pick('size') ?? base.size,
    depth: pick('depth') ?? base.depth,
    seats: pick('seats') ?? base.seats,
    dx: pick('dx') ?? base.dx,
    dy: pick('dy') ?? base.dy,
    aisle: pick('aisle') ?? 2.0,
    front: pick('front') ?? 2.5,
  };
}

const alongEnd = (t) => { const a = ((Number(t.angle) || (t.dir === 'v' ? 90 : 0)) * Math.PI) / 180; return [t.x + Math.cos(a) * t.len, t.y + Math.sin(a) * t.len]; };

function blockers(project, front) {
  const list = [];
  stageParts(project.venue).forEach((p) => {
    if (p.rot) { const b = partBox(p); list.push({ x: b.x - 1, y: b.y - 1, w: b.w + 2, h: b.h + 2 }); return; } // turned stage: keep clear around it
    if (p.type === 'circle') list.push({ x: p.cx - p.r - 1, y: 0, w: p.r * 2 + 2, h: p.cy + p.r + front });
    else if (p.runway) list.push({ x: p.x - 1, y: p.y, w: p.w + 2, h: p.h + 1 });
    else list.push({ x: p.x - 1, y: 0, w: p.w + 2, h: p.y + p.h + front }); // from the back wall to in front of the stage
  });
  project.items.forEach((it) => {
    if (!itemType(it.type).blocks) return;
    const b = itemBox(it);
    list.push({ x: it.x - b.w / 2, y: it.y - b.h / 2, w: b.w, h: b.h });
  });
  // truss towers, totems and goalpost legs stand on the floor: keep tables clear of their bases
  ((project.lx && project.lx.trusses) || []).forEach((t) => {
    const k = t.kind || 'straight';
    const feet = k === 'tower' ? [[t.x, t.y]] : k === 'goalpost' ? [[t.x, t.y], alongEnd(t)] : [];
    feet.forEach(([x, y]) => list.push({ x: x - 0.7, y: y - 0.7, w: 1.4, h: 1.4 }));
  });
  return list;
}

function hits(cx, cy, r, rects) {
  return rects.some((b) => cx + r > b.x && cx - r < b.x + b.w && cy + r > b.y && cy - r < b.y + b.h);
}

/**
 * Returns { units: [{x, y, rot}], kind, size, depth, seatsEach, sides, arc, placedSeats, capacity, fits }.
 * capacity = how many people the room could take in this layout.
 */
export function autoSeating(project) {
  const v = project.venue;
  const pax = Math.max(0, Math.round(project.info.pax || 0));
  const lay = layoutFor(v);
  if (!lay) return { units: [], kind: 'none', seatsEach: 0, placedSeats: 0, capacity: 0, fits: true };
  const base = { kind: lay.kind, size: lay.size, depth: lay.depth || lay.size, seatsEach: lay.seats, sides: lay.sides || 1, arc: !!lay.arc };
  const st = stageRect(v);
  const top = (st ? st.front + lay.front : WALL_MARGIN);
  const mid = v.width / 2;

  // U-shape and boardroom: one arrangement sized for the pax, in front of the stage.
  if (lay.special) {
    const per = lay.seats, want = Math.max(1, Math.ceil(pax / per));
    const roomW = v.width - WALL_MARGIN * 2, roomD = v.length - top - WALL_MARGIN;
    // the most tables that fit in the room (a U or a boardroom suits small meetings)
    const max = lay.special === 'board'
      ? Math.max(1, Math.floor(roomW / lay.size))
      : Math.max(3, Math.floor((roomW - lay.depth * 2) / lay.size) + 2 * Math.max(1, Math.floor((roomD - 1) / lay.size)));
    const n = Math.min(want, max);
    const units = [];
    if (lay.special === 'board') {
      // one long table: tables end to end, chairs both sides
      const len = n * lay.size;
      const y = top + lay.depth / 2 + 1;
      for (let i = 0; i < n; i++) units.push({ x: r2(mid - len / 2 + lay.size * (i + 0.5)), y: r2(y), rot: 0 });
    } else {
      // U open toward the stage: base row at the back, two arms coming forward; chairs on the outside
      const maxArm = Math.max(1, Math.floor((roomD - 1) / lay.size));
      const arm = Math.min(maxArm, Math.max(1, Math.round(n / 3))), back = Math.max(1, n - arm * 2);
      const span = back * lay.size, y0 = top + arm * lay.size + 0.6;
      for (let i = 0; i < back; i++) units.push({ x: r2(mid - span / 2 + lay.size * (i + 0.5)), y: r2(y0), rot: 0 });
      for (let i = 0; i < arm; i++) {
        const y = r2(y0 - lay.depth / 2 - lay.size * (i + 0.5));
        units.push({ x: r2(mid - span / 2 - lay.depth / 2), y, rot: 90 });
        units.push({ x: r2(mid + span / 2 + lay.depth / 2), y, rot: 270 });
      }
    }
    const capacity = max * per, seats = units.length * per;
    return { units, ...base, placedSeats: Math.min(pax, seats), capacity, fits: want <= max, short: Math.max(0, pax - capacity) };
  }

  const poly = roomPolygon(v);
  const rects = blockers(project, lay.front);
  const r = Math.max(lay.size, lay.depth || 0) / 2 + lay.clear;
  const spots = [];
  const startY = top + lay.dy / 2;
  for (let y = startY; y <= v.length - WALL_MARGIN - lay.dy / 2 + 1e-6; y += lay.dy) {
    const row = [];
    for (let x = WALL_MARGIN + lay.dx / 2; x <= v.width - WALL_MARGIN - lay.dx / 2 + 1e-6; x += lay.dx) {
      if (lay.aisle > 0 && Math.abs(x - mid) < lay.aisle / 2 + lay.size / 2) continue; // centre aisle
      const inRoom = [[x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r]].every(([px, py]) => pointInPolygon(px, py, poly));
      if (!inRoom || hits(x, y, r, rects)) continue;
      // herringbone: each side angled toward the centre
      row.push({ x: r2(x), y: r2(y), rot: lay.angle ? (x < mid ? lay.angle : -lay.angle) : 0 });
    }
    row.sort((a, b) => Math.abs(a.x - mid) - Math.abs(b.x - mid));
    spots.push(...row);
  }

  const capacity = spots.length * lay.seats;
  const needed = Math.ceil(pax / lay.seats);
  const units = spots.slice(0, needed);
  return {
    units,
    ...base,
    placedSeats: Math.min(pax, units.length * lay.seats),
    capacity,
    fits: needed <= spots.length,
    short: Math.max(0, pax - capacity),
  };
}

// ---------- Tables edited by hand ----------
// project.tables = { kind, size, depth, seats, list: [{ id, x, y, rot, size?, depth?, seats? }] }
// Once tables are edited by hand, Pax no longer moves them.
const tid = () => 'tb_' + Math.random().toString(36).slice(2, 9);
const r2 = (n) => Math.round(n * 100) / 100;

export function tablesFromAuto(project) {
  const s = autoSeating(project);
  const lay = layoutFor(project.venue) || LAYOUTS.banquet;
  return {
    sides: s.sides || lay.sides || 1,
    arc: !!(s.arc || lay.arc),
    kind: s.kind !== 'none' ? s.kind : lay.kind,
    size: s.size || lay.size,
    depth: s.depth || lay.depth || lay.size,
    seats: s.seatsEach || lay.seats,
    list: s.units.map((u) => ({ id: tid(), x: u.x, y: u.y, rot: u.rot || 0 })),
  };
}

export function manualSeating(project) {
  const t = project.tables;
  const units = t.list.map((u) => ({ id: u.id, x: u.x, y: u.y, rot: u.rot || 0, size: u.size ?? t.size, depth: u.depth ?? t.depth, seats: u.seats ?? t.seats }));
  const seats = t.kind === 'high' ? 0 : units.reduce((a, u) => a + (Number(u.seats) || 0), 0);
  return { manual: true, units, kind: t.kind, sides: t.sides || 1, arc: !!t.arc, size: t.size, depth: t.depth, seatsEach: t.seats, placedSeats: seats, capacity: seats, fits: true, short: 0 };
}

// The seating the plot shows: hand-edited tables if there are any, otherwise the automatic layout.
export function seatingFor(project) {
  return project.tables && Array.isArray(project.tables.list) ? manualSeating(project) : autoSeating(project);
}

// A new table: next to the last one if there is room, otherwise in the middle of the audience area.
export function newTable(project) {
  const t = project.tables;
  const lay = Object.values(LAYOUTS).find((l) => l.kind === t.kind) || LAYOUTS.banquet;
  const v = project.venue, poly = roomPolygon(v), st = stageRect(v);
  const free = (x, y) => pointInPolygon(x, y, poly) && !t.list.some((u) => Math.hypot(u.x - x, u.y - y) < Math.min(lay.dx, lay.dy) * 0.9);
  const last = t.list[t.list.length - 1];
  const tries = last ? [[last.x + lay.dx, last.y], [last.x - lay.dx, last.y], [last.x, last.y + lay.dy], [last.x, last.y - lay.dy]] : [];
  const mid = [v.width / 2, ((st ? st.front : 0) + v.length) / 2];
  for (let k = 0; k < 12; k++) tries.push([mid[0] + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * lay.dx, mid[1]]);
  const [x, y] = tries.find(([a, b]) => free(a, b)) || mid;
  return { id: tid(), x: r2(x), y: r2(y), rot: 0 };
}
