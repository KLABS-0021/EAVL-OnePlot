// Pixel tab (MADRIX-style preview): LED tape strips along the stage edge, a truss, a podium… and their effects.
// A strip is a line of points on the plan at a height: { id, name, points: [{x, y}], z, closed, ppm, effect,
// colors: ['#hex', …], speed, bright, follow: 'none' | 'looks' | 'music' }.
// Preview only: nothing is sent to real lights.

export const EFFECTS = [
  ['solid', 'Solid colour'], ['chase', 'Chase'], ['wave', 'Wave'], ['rainbow', 'Rainbow'],
  ['client', 'Client colours (flow)'], ['sparkle', 'Sparkle'], ['strobe', 'Strobe'],
];
export const PPM = [30, 60, 96, 144]; // pixels per metre (real tape)
export const CLIENT_DEFAULT = ['#E5348A', '#7A5AF8', '#1F5FD6'];

export const emptyPixel = () => ({ strips: [] });

/** Corners of the strip, closed back to the start if it goes round something. */
function path(strip) { const p = strip.points || []; return strip.closed && p.length > 2 ? [...p, p[0]] : p; }
export function stripLength(strip) {
  const p = path(strip);
  let L = 0;
  for (let i = 1; i < p.length; i++) L += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y, (p[i].z ?? strip.z ?? 0) - (p[i - 1].z ?? strip.z ?? 0));
  return Math.round(L * 100) / 100;
}
export const pixelCount = (strip) => Math.round(stripLength(strip) * (strip.ppm || 60));

/** Where the pixels are: [{ x, y, z, u }] with u = 0..1 along the strip. At most `max` points (the 3D preview). */
export function stripSamples(strip, max = 900) {
  const p = path(strip), L = stripLength(strip);
  if (p.length < 2 || L <= 0) return [];
  const n = Math.max(2, Math.min(max, pixelCount(strip)));
  const out = [];
  const zz = (q) => q.z ?? strip.z ?? 0;
  let seg = 1, segStart = 0, segLen = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y, zz(p[1]) - zz(p[0]));
  for (let i = 0; i < n; i++) {
    const d = ((i + 0.5) / n) * L;
    while (d > segStart + segLen && seg < p.length - 1) { segStart += segLen; seg += 1; segLen = Math.hypot(p[seg].x - p[seg - 1].x, p[seg].y - p[seg - 1].y, zz(p[seg]) - zz(p[seg - 1])); }
    const k = segLen ? (d - segStart) / segLen : 0, a = p[seg - 1], b = p[seg];
    const za = a.z ?? strip.z ?? 0, zb = b.z ?? strip.z ?? 0; // each corner can have its own height (up a wall, onto a truss…)
    out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: za + (zb - za) * k, u: d / L });
  }
  return out;
}

const hex = (h) => { const n = parseInt(String(h || '#ffffff').slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
function hsv(h, s = 1, v = 1) {
  const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][((i % 6) + 6) % 6];
}
const rnd = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

/**
 * Colour of one pixel (r, g, b 0..1). u = place along the strip (0..1), t = time in seconds.
 * ctx: { colors (from the current look, when the strip follows looks), bpm (when it follows the music) }.
 */
export function pixelColor(strip, u, t = 0, ctx = {}) {
  const cols = (strip.follow === 'looks' && ctx.colors && ctx.colors.length ? ctx.colors : strip.colors && strip.colors.length ? strip.colors : CLIENT_DEFAULT).map(hex);
  const sp = Number(strip.speed ?? 1);
  // following the music: the effect moves on the beat of the song
  const beat = strip.follow === 'music' && ctx.bpm ? (t * ctx.bpm) / 60 : t * sp;
  const br = (strip.bright ?? 100) / 100;
  let c;
  switch (strip.effect || 'solid') {
    case 'chase': { const pos = (beat * 0.5) % 1, d = Math.min(Math.abs(u - pos), 1 - Math.abs(u - pos)); c = d < 0.08 ? mix(cols[0], [0, 0, 0], d / 0.08) : mix(cols[1] || cols[0], [0, 0, 0], 0.88); break; }
    case 'wave': { const k = 0.5 + 0.5 * Math.sin((u * 4 - beat * 0.8) * Math.PI * 2); c = mix(cols[0], cols[1] || [0, 0, 0], k); break; }
    case 'rainbow': c = hsv((u + beat * 0.15) % 1); break;
    case 'client': { const x = (((u * 2 - beat * 0.25) % 1) + 1) % 1 * cols.length, i = Math.floor(x); c = mix(cols[i % cols.length], cols[(i + 1) % cols.length], x - i); break; }
    case 'sparkle': { const slot = Math.floor(beat * 6), on = rnd(Math.floor(u * 997) * 13.1 + slot) > 0.86; c = on ? [1, 1, 1] : mix(cols[0], [0, 0, 0], 0.7); break; }
    case 'strobe': c = Math.floor(beat * 8) % 2 ? cols[0] : [0, 0, 0]; break;
    default: c = cols[0];
  }
  return [c[0] * br, c[1] * br, c[2] * br];
}

/** The main colours of a look (for strips that follow the looks): the two most used light colours. */
export function lookColours(look) {
  if (!look || !look.state) return [];
  const n = {};
  Object.values(look.state).forEach((s) => { if (s && s.color && (s.intensity ?? 100) > 0) n[s.color] = (n[s.color] || 0) + 1; });
  return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => c);
}

/** Ready-made strip shapes. r = corners of a box { x, y, w, h } (top-left, plan metres). */
export function stripAlongLine(id, name, a, b, z) { return { id, name, points: [{ x: a.x, y: a.y }, { x: b.x, y: b.y }], z, closed: false, ppm: 60, effect: 'client', colors: [...CLIENT_DEFAULT], speed: 1, bright: 100, follow: 'none' }; }
export function stripAroundBox(id, name, r, z) {
  return { id, name, points: [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }], z, closed: true, ppm: 60, effect: 'rainbow', colors: [...CLIENT_DEFAULT], speed: 1, bright: 100, follow: 'none' };
}
