// Auto seating: fills the room with tables or chairs for the typed pax.
// Keeps clear of the stage, walls, and "blocking" items (pillars, console area, risers).
import { roomPolygon, pointInPolygon, stageRect } from './project.js';
import { itemBox, itemType } from './items.js';

const LAYOUTS = {
  // spacing = centre-to-centre distance; size = footprint drawn; seats = people per unit
  banquet: { kind: 'round', dx: 3.0, dy: 3.0, size: 1.8, seats: 10, clear: 0.6 },
  theatre: { kind: 'chair', dx: 0.55, dy: 0.95, size: 0.45, seats: 1, clear: 0.05 },
  classroom: { kind: 'desk', dx: 2.1, dy: 1.6, size: 1.8, depth: 0.6, seats: 3, clear: 0.2 },
  cocktail: { kind: 'high', dx: 3.5, dy: 3.5, size: 0.8, seats: 10, clear: 0.4 },
};

const WALL_MARGIN = 1.5; // walkway along the walls
const STAGE_GAP = 2.5; // space in front of the stage
const AISLE = 2.0; // centre aisle width

function blockers(project) {
  const list = [];
  const st = stageRect(project.venue);
  if (st) list.push({ x: st.x - 1, y: 0, w: st.w + 2, h: st.h + STAGE_GAP });
  project.items.forEach((it) => {
    if (!itemType(it.type).blocks) return;
    const b = itemBox(it);
    list.push({ x: it.x - b.w / 2, y: it.y - b.h / 2, w: b.w, h: b.h });
  });
  return list;
}

function hits(cx, cy, r, rects) {
  return rects.some((b) => cx + r > b.x && cx - r < b.x + b.w && cy + r > b.y && cy - r < b.y + b.h);
}

/**
 * Returns { units: [{x, y}], kind, seatsEach, placedSeats, capacity, fits }.
 * capacity = how many people the room could take in this layout.
 */
export function autoSeating(project) {
  const v = project.venue;
  const layoutId = v.seating;
  const pax = Math.max(0, Math.round(project.info.pax || 0));
  if (layoutId === 'none' || !LAYOUTS[layoutId]) return { units: [], kind: 'none', seatsEach: 0, placedSeats: 0, capacity: 0, fits: true };

  const lay = LAYOUTS[layoutId];
  const poly = roomPolygon(v);
  const rects = blockers(project);
  const r = lay.size / 2 + lay.clear;
  const mid = v.width / 2;

  // Every spot where a unit could go, front rows first, from the centre aisle outwards.
  const spots = [];
  // Audience starts in front of the stage (never beside it).
  const st = stageRect(v);
  const startY = (st ? st.h + STAGE_GAP : WALL_MARGIN) + lay.dy / 2;
  for (let y = startY; y <= v.length - WALL_MARGIN - lay.dy / 2 + 1e-6; y += lay.dy) {
    const row = [];
    for (let x = WALL_MARGIN + lay.dx / 2; x <= v.width - WALL_MARGIN - lay.dx / 2 + 1e-6; x += lay.dx) {
      if (Math.abs(x - mid) < AISLE / 2 + lay.size / 2) continue; // centre aisle
      const inRoom = [[x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r]].every(([px, py]) => pointInPolygon(px, py, poly));
      if (!inRoom || hits(x, y, r, rects)) continue;
      row.push({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 });
    }
    row.sort((a, b) => Math.abs(a.x - mid) - Math.abs(b.x - mid));
    spots.push(...row);
  }

  const capacity = spots.length * lay.seats;
  const needed = Math.ceil(pax / lay.seats);
  const units = spots.slice(0, needed);
  return {
    units,
    kind: lay.kind,
    size: lay.size,
    depth: lay.depth || lay.size,
    seatsEach: lay.seats,
    placedSeats: Math.min(pax, units.length * lay.seats),
    capacity,
    fits: needed <= spots.length,
    short: Math.max(0, pax - capacity),
  };
}
