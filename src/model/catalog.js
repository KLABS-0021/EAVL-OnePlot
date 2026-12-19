// The Library: every thing you can put on the plan, in one searchable list.
// Each entry knows how it is placed (the same "placing" the editor already uses).
import { ITEM_TYPES, ITEM_GROUPS } from './items.js';
import { UTIL_TYPES, UTIL_GROUPS } from './util.js';
import { SOUND_KINDS } from './sound.js';

// Categories, in the order they are listed, each with its own colour.
export const CATS = [
  { id: 'lx', label: 'Lighting', color: '#4D8DFF' },
  { id: 'sound', label: 'Sound', color: '#12B76A' },
  { id: 'backline', label: 'Backline', color: '#F79009' },
  { id: 'led', label: 'LED / Video', color: '#9E77ED' },
  { id: 'pixel', label: 'Pixel', color: '#E5348A' },
  { id: 'stage', label: 'Stage', color: '#2ED3B7' },
  { id: 'tables', label: 'Tables & chairs', color: '#D6BBFB' },
  { id: 'people', label: 'Audience & people', color: '#FDA29B' },
  { id: 'foh', label: 'FOH & guests', color: '#84CAFF' },
  { id: 'fnb', label: 'Food & drink', color: '#FEC84B' },
  { id: 'gear', label: 'Gear & cases', color: '#98A2B3' },
  { id: 'backstage', label: 'Backstage', color: '#B692F6' },
  { id: 'building', label: 'Building', color: '#D0D5DD' },
  { id: 'util', label: 'Utilities', color: '#FD853A' },
];
export const catOf = (id) => CATS.find((c) => c.id === id) || CATS[CATS.length - 1];

/**
 * All entries. ctx: { fixtures (fixture library), speakers (speaker library), panels (LED panel library) }.
 * entry: { key, label, cat, sub (small grey line), words (extra search words), placing }
 */
export function buildCatalog({ fixtures = [], speakers = [], panels = [] } = {}) {
  const out = [];
  const add = (e) => out.push({ words: '', sub: '', ...e });
  // lighting: your fixture library + the lighting desks
  fixtures.forEach((f) => add({ key: 'fx:' + f.id, label: `${f.brand ? f.brand + ' ' : ''}${f.model}`, sub: f.type, cat: 'lx', words: `light fixture ${f.type} moving head ${f.model}`, placing: { type: 'fixture', libId: f.id } }));
  // sound: your speakers + mics, mixers, stage boxes, amps
  speakers.forEach((sp) => add({ key: 'sp:' + sp.id, label: `${sp.brand ? sp.brand + ' ' : ''}${sp.model}`, sub: sp.type || 'Speaker', cat: 'sound', words: `speaker pa ${sp.type || ''} ${sp.model}`, placing: { type: 'sound', kind: 'speaker', libId: sp.id } }));
  SOUND_KINDS.filter((k) => k.id !== 'speaker').forEach((k) => add({ key: 'sk:' + k.id, label: k.id === 'console' ? 'Mixer (M32 / X32 / WING)' : k.label, sub: 'Sound', cat: 'sound', words: `${k.id} ${k.label} sound audio ${k.id === 'console' ? 'mixer desk midas behringer wing m32 x32 foh' : ''}`, placing: { type: 'sound', kind: k.id } }));
  // LED / video
  panels.forEach((p) => add({ key: 'lw:' + p.id, label: `LED wall · ${p.brand ? p.brand + ' ' : ''}${p.model}`, sub: p.pitch ? `${p.pitch} mm` : 'LED panel', cat: 'led', words: 'led wall screen video panel', placing: { type: 'ledwall', libId: p.id } }));
  add({ key: 'tv', label: 'TV / monitor', sub: 'Confidence, DSM, prompter', cat: 'led', words: 'tv monitor screen confidence dsm prompter display', placing: { type: 'tv' } });
  add({ key: 'tape', label: 'LED tape (draw it)', sub: 'Click the corners on the plan', cat: 'pixel', words: 'pixel led tape strip neon madrix', placing: { type: 'pixel' } });
  // venue + department items
  ITEM_TYPES.forEach((t) => {
    const cat = t.group === 'backline' ? 'backline' : t.dept === 'lx' ? 'lx' : t.dept === 'sound' ? 'sound' : t.dept === 'led' ? 'led' : t.group;
    const grp = (ITEM_GROUPS.find(([g]) => g === t.group) || [])[1] || '';
    add({ key: 'it:' + t.id, label: t.label, sub: grp, cat: catOf(cat).id === cat ? cat : 'building', words: `${t.id} ${grp} ${t.words || ''} ${(t.opts || []).flatMap((o) => o.choices.map((c) => c[1])).join(' ')}`, placing: { type: 'item', id: t.id } });
  });
  // utilities: power, generators, hang points, hoists, cables, crew, safety
  UTIL_TYPES.forEach((t) => {
    const grp = (UTIL_GROUPS.find(([g]) => g === t.group) || [])[1] || '';
    add({ key: 'ut:' + t.id, label: t.label, sub: grp, cat: 'util', words: `${t.id} ${t.code || ''} ${grp} ${t.id === 'motor' ? 'hoist chain' : ''} ${t.id === 'hangpoint' ? 'hanging rigging point' : ''}`, placing: { type: 'util', id: t.id } });
  });
  return out;
}

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
/** How different two words are (number of letters to change), stopping early once it is more than `max`. */
function dist(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = cur[0];
    for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); best = Math.min(best, cur[j]); }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Two letters swapped ("chiar" → "chair"). */
const swapped = (a, b) => { if (a.length !== b.length) return false; const d = []; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d.push(i); return d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]]; };

/** Search: every word you type must match (start of a word, inside a word, or a small typo). Best first. */
export function searchCatalog(entries, q) {
  const terms = norm(q).split(' ').filter(Boolean);
  if (!terms.length) return entries;
  const scored = [];
  for (const e of entries) {
    const label = norm(e.label), hay = norm(`${e.label} ${e.sub} ${catOf(e.cat).label} ${e.words}`), words = hay.split(' ');
    let score = 0, ok = true;
    for (const t of terms) {
      let s = 0;
      if (label.startsWith(t)) s = 6;
      else if (words.some((w) => w.startsWith(t))) s = label.includes(t) ? 5 : 4;
      else if (hay.includes(t)) s = 2;
      else {
        const near = (w) => w.length >= 3 && (dist(t, w.slice(0, t.length + 1), 2) <= (t.length >= 7 ? 2 : 1) || swapped(t, w.slice(0, t.length)));
        if (t.length >= 4 && label.split(' ').some(near)) s = 1.5; // a typo in the name itself ranks first
        else if (t.length >= 4 && words.some(near)) s = 1;
      }
      if (!s) { ok = false; break; }
      score += s;
    }
    if (ok) scored.push([e, score]);
  }
  return scored.sort((a, b) => b[1] - a[1]).map(([e]) => e);
}
