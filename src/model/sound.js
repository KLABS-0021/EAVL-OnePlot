// Sound logic: speaker types, delay times, coverage cones and cable lengths.

export const SPEAKER_TYPES = ['Line array', 'Subwoofer', 'Point source top', 'Front fill', 'Delay', 'Wedge monitor', 'Side fill', 'Drum fill'];
export const MAIN_TYPES = ['Line array', 'Point source top']; // what delays are timed against

export const SOUND_KINDS = [
  { id: 'mic', label: 'Mic', w: 0.4, h: 0.4 },
  { id: 'console', label: 'Console', w: 1.6, h: 0.9 },
  { id: 'stagebox', label: 'Stage box', w: 0.6, h: 0.4 },
  { id: 'amp', label: 'Amp rack', w: 0.7, h: 0.7 },
];

export const MIC_TYPES = ['Wired', 'Handheld wireless', 'Headset wireless', 'Lapel wireless', 'IEM pack'];

export const SOUND_COLOR = '#0E9384';
export const SPEED_OF_SOUND = 343; // m/s at about 20 °C

export function emptySound() {
  return { items: [], cables: [], showCoverage: true };
}

const r1 = (n) => Math.round(n * 10) / 10;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Delay time (ms) for every 'Delay' speaker: distance to the nearest main PA ÷ speed of sound. */
export function delayTimes(items, library) {
  const typeOf = (it) => library.find((l) => l.id === it.libId)?.type;
  const mains = items.filter((it) => it.kind === 'speaker' && MAIN_TYPES.includes(typeOf(it)));
  const out = {};
  items.filter((it) => it.kind === 'speaker' && typeOf(it) === 'Delay').forEach((d) => {
    if (!mains.length) { out[d.id] = null; return; }
    const near = mains.reduce((best, m) => (dist(m, d) < dist(best, d) ? m : best), mains[0]);
    const metres = dist(near, d);
    out[d.id] = { ms: r1((metres / SPEED_OF_SOUND) * 1000), metres: r1(metres), from: near.id };
  });
  return out;
}

/**
 * Coverage cone: a wedge from the speaker, pointing in its aim direction (degrees, 0 = towards the
 * audience / down the plot), opening by the horizontal coverage angle, as long as the throw.
 */
export function conePath(x, y, aimDeg, angleDeg, throwM) {
  const half = (Math.min(angleDeg, 179) / 2) * (Math.PI / 180);
  const aim = (aimDeg * Math.PI) / 180;
  // aim 0 points down (+y)
  const dir = (a) => ({ x: x + Math.sin(a) * throwM, y: y + Math.cos(a) * throwM });
  const p1 = dir(aim - half), p2 = dir(aim + half);
  return `M${x} ${y} L${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A${throwM} ${throwM} 0 0 0 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} Z`;
}

/** Rough level at a distance, from max SPL at 1 m, losing 6 dB per doubling of distance. */
export const splAt = (maxSpl, metres) => Math.round(maxSpl - 20 * Math.log10(Math.max(1, metres)));

export function cableLength(points) {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += dist(points[i - 1], points[i]);
  return r1(total);
}
