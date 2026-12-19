// OnePlot Lab: typed commands in plain words, e.g. "add 6 beams on front truss", "house 50", "truss 12 m".
// When something is missing it makes a sensible guess and says so ("beam on truss" → 4 beams on the front truss).

const NUMS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, sixteen: 16, twenty: 20, a: 1, an: 1, pair: 2, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, lapan: 8, sepuluh: 10 };
// words → fixture type in the library
export const KINDS = [
  [/\bbeams?\b|\bsharpy|\bsharpies/, 'Moving Head Beam', 'beam'],
  [/\bspots?\b/, 'Moving Head Spot', 'spot'],
  [/\bwash(es)?\b|\bbee ?eyes?\b/, 'Moving Head Wash', 'wash'],
  [/\bprofiles?\b/, 'Moving Head Profile', 'profile'],
  [/\bhybrids?\b/, 'Moving Head Hybrid', 'hybrid'],
  [/\bpars?\b|\bparcans?\b/, 'PAR', 'PAR'],
  [/\bstrobes?\b/, 'Strobe', 'strobe'],
  [/\bblinders?\b/, 'Blinder', 'blinder'],
  [/\bled ?bars?\b|\bbars?\b|\bbattens?\b/, 'LED Bar', 'LED bar'],
  [/\bfollow ?spots?\b/, 'Followspot', 'followspot'],
];
const plural = (n, w) => (n === 1 ? w : w.endsWith('h') ? w + 'es' : w + 's');

/** The front truss: one with "front" in its name, else the straight truss nearest the audience (biggest y). */
export function frontTruss(trusses) {
  if (!trusses.length) return null;
  const byName = trusses.find((t) => /front|fohs?\b|depan/i.test(t.name || ''));
  if (byName) return byName;
  const straight = trusses.filter((t) => (t.kind || 'straight') === 'straight');
  return [...(straight.length ? straight : trusses)].sort((a, b) => b.y - a.y)[0];
}
function findTruss(text, trusses) {
  if (!trusses.length) return null;
  const words = ['front', 'mid', 'middle', 'back', 'rear', 'side', 'left', 'right', 'upstage', 'downstage', 'circle', 'tower'];
  for (const w of words) {
    if (!new RegExp(`\\b${w}\\b`).test(text)) continue;
    const key = w === 'middle' ? 'mid' : w === 'rear' ? 'back' : w;
    const t = trusses.find((x) => (x.name || '').toLowerCase().includes(key));
    if (t) return t;
    if (key === 'front' || key === 'downstage') return frontTruss(trusses);
    if (key === 'back' || key === 'upstage') return [...trusses].sort((a, b) => a.y - b.y)[0];
  }
  const m = text.match(/truss\s*#?(\d+)/);
  if (m) return trusses[Number(m[1]) - 1] || null;
  return trusses.find((t) => t.name && text.includes(t.name.toLowerCase())) || null;
}

/**
 * Read a typed command. Returns null when it isn't one of these:
 *  { kind: 'lights', n, type, lib, truss, floor, label, guessed: [what was guessed] }
 *  { kind: 'house', level, label }
 */
export function parseCommand(q, { trusses = [], library = [] } = {}) {
  const text = ' ' + String(q || '').toLowerCase().replace(/[^\w\s#%.]/g, ' ').replace(/\s+/g, ' ') + ' ';
  if (!text.trim()) return null;
  // house lights
  const h = text.match(/\bhouse( lights?)?\s*(off|on|full|\d{1,3})\s*%?/);
  if (h) {
    const v = h[2] === 'off' ? 0 : h[2] === 'on' || h[2] === 'full' ? 100 : Math.max(0, Math.min(100, Number(h[2])));
    const level = [100, 70, 50, 30, 0].reduce((best, x) => (Math.abs(x - v) < Math.abs(best - v) ? x : best), 100);
    return { kind: 'house', level, label: level ? `House lights ${level}%` : 'House lights off' };
  }
  const dl = text.match(/\b(\d{1,3})\s*(ceiling )?(down ?lights?|downlight)\b|\b(down ?lights?)\s*(\d{1,3})\b/);
  if (dl) { const n = Number(dl[1] || dl[5]); return { kind: 'downlights', n, label: `${n} ceiling downlights, spread evenly` }; }
  // lights: "<n> <kind> on <truss>"
  const k = KINDS.find(([re]) => re.test(text));
  let lib = null;
  if (!k) { // maybe a model name from the library ("6 sharpy", "jun pro beam")
    lib = library.find((l) => l.model && text.includes(' ' + l.model.toLowerCase().split(' ')[0] + ' ') && l.model.length > 2);
    if (!lib) return null;
  }
  const type = k ? k[1] : lib.type;
  const word = k ? k[2] : lib.model;
  if (!lib) lib = [...library].filter((l) => l.type === type).sort((a, b) => (b.lastUsed || 0) - (a.lastUsed || 0))[0] || null;
  const guessed = [];
  let n = null;
  const dm = text.match(/\b(\d{1,3})\s*x?\b/);
  if (dm) n = Number(dm[1]);
  else { const w = Object.keys(NUMS).find((x) => new RegExp(`\\b${x}\\b`).test(text) && !['a', 'an'].includes(x)); if (w) n = NUMS[w]; }
  if (!n) { n = 4; guessed.push('4 lights'); }
  n = Math.max(1, Math.min(48, n));
  const floor = /\bfloor\b|\bground\b|\blantai\b/.test(text);
  let truss = floor ? null : findTruss(text, trusses);
  if (!floor && !truss) { truss = frontTruss(trusses); if (truss) guessed.push(`the ${truss.name || 'front truss'}`); else guessed.push('on the floor (no truss yet)'); }
  const where = truss ? `spread on ${truss.name || 'the truss'}` : 'on the floor in front of the stage';
  const label = lib
    ? `Add ${n} ${plural(n, word)} ${where}`
    : `Add ${n} ${plural(n, word)}: no ${word} in your fixture library yet`;
  return { kind: 'lights', n, type, lib, truss, floor: !truss, label, guessed };
}

/** Examples for the command sheet (OnePlot menu → Command sheet). */
export const COMMAND_SHEET = [
  ['Lights', [
    ['add 6 beams on front truss', 'Six of your beam lights, spread evenly on the front truss'],
    ['8 wash on mid truss', 'Eight wash lights on the mid truss'],
    ['4 par on floor', 'Four PARs on the floor in front of the stage'],
    ['beam on truss', 'Not complete: it guesses 4 beams on the front truss and tells you'],
    ['light presets', 'Ready-made rigs (flown, towers, floor)'],
    ['show light', 'Turn the show lights on or off'],
    ['make looks', 'Designed looks: Walk-in, Speech, Show, Party'],
    ['hide the aim balls', 'Clean picture without the aim points'],
  ]],
  ['Room', [
    ['house 50', 'House lights to 50% (100 / 70 / 50 / 30 / off)'],
    ['house off', 'House lights off for the show'],
    ['48 downlights', 'How many ceiling downlights (spread evenly over the room)'],
    ['2d plan / 3d view', 'Switch the view'],
    ['present', 'Full screen for the client'],
  ]],
  ['Files', [
    ['dmx patch', 'Universe and address of every light'],
    ['export', 'PDF / PNG for the crew'],
    ['test pattern', 'LED test pattern on all walls'],
  ]],
];
