// Trace from plan: put a venue plan under the layout, set its scale, then click the room corners.
const r2 = (n) => Math.round(n * 100) / 100;

/** A new plan picture laid over the room: as wide as the room to start with (scale it next). */
export function newUnderlay(venue, pic) {
  const w = venue.width, h = (w * pic.hPx) / pic.wPx;
  return { src: pic.src, x: 0, y: 0, w, h, opacity: 0.5, show: true, scaled: false, pages: pic.pages || 1, page: pic.page || 1 };
}

/** Two clicked points are `realM` metres apart in real life: resize the picture around the first point. */
export function applyScale(u, p1, p2, realM) {
  const measured = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
  if (!(measured > 0) || !(realM > 0)) return u;
  const k = realM / measured;
  return { ...u, x: r2(p1[0] - (p1[0] - u.x) * k), y: r2(p1[1] - (p1[1] - u.y) * k), w: u.w * k, h: u.h * k, scaled: true };
}

/** Walls are usually square: a click that is nearly straight across / down from the last corner snaps straight. */
export function snapOrtho(prev, p, tol = 0.15) {
  if (!prev) return p;
  const dx = p[0] - prev[0], dy = p[1] - prev[1];
  if (Math.abs(dx) < Math.abs(dy) * tol) return [prev[0], p[1]];
  if (Math.abs(dy) < Math.abs(dx) * tol) return [p[0], prev[1]];
  return p;
}

/** Finish tracing: the corners become the room. Everything shifts so the room's top-left is 0, 0. */
export function finishTrace(project, pts) {
  if (!pts || pts.length < 3) return project;
  const minX = Math.min(...pts.map((p) => p[0])), minY = Math.min(...pts.map((p) => p[1]));
  const points = pts.map(([x, y]) => [r2(x - minX), r2(y - minY)]);
  const width = r2(Math.max(...points.map((p) => p[0]))), length = r2(Math.max(...points.map((p) => p[1])));
  const v = project.venue;
  const underlay = v.underlay ? { ...v.underlay, x: r2(v.underlay.x - minX), y: r2(v.underlay.y - minY) } : v.underlay;
  return { ...project, venue: { ...v, shape: 'custom', points, width, length, underlay } };
}

/** Length of each wall of a room outline (for checking against the venue's numbers). */
export function wallLengths(points) {
  return points.map((p, i) => { const q = points[(i + 1) % points.length]; return r2(Math.hypot(q[0] - p[0], q[1] - p[1])); });
}
