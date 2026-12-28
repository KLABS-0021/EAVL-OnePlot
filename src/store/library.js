// The fixture library is shared by every project (saved once, reused in every show).
import { get, set, transaction, update as updateSaved, tellTabs, onTabs, TAB, reportSaveProblem } from './db.js';
import { goodGear } from './repair.js';
import { useCallback, useEffect, useState } from 'react';
import { COMPANY_LX } from './companyFixtures.js';

const memory = {};

const KIND = { 'oneplot:lx-library': 'lx', 'oneplot:snd-library': 'sound', 'oneplot:led-library': 'led' };
const clean = (key, v) => (Array.isArray(v) ? v.filter((l) => goodGear(KIND[key], l)) : []); // a damaged entry never stops the app
// Change the saved list itself (not this tab's copy of it), so two tabs don't undo each other.
async function save(key, fn) {
  memory[key] = fn(memory[key] || []);
  try { await updateSaved(key, (v) => fn(Array.isArray(v) ? v : [])); tellTabs({ type: 'library', key, tab: TAB }); } catch { reportSaveProblem('Your gear library could not be saved on this device.'); }
}

// key: 'oneplot:lx-library' (fixtures) or 'oneplot:snd-library' (speakers)
// Panels Echelon AVL owns. Added once to the LED library (weight and power still to fill in).
export const COMPANY_LED = [
  { id: 'eavl-p29-1000x500', brand: 'Echelon AVL', model: 'P2.9 1000×500', type: 'LED panel', desc: 'Company stock', weight: '', power: '', size: '1000 × 500 mm', photo: null, panelW: 1000, panelH: 500, pitch: 2.976 },
  { id: 'eavl-p29-500x500', brand: 'Echelon AVL', model: 'P2.9 500×500', type: 'LED panel', desc: 'Company stock', weight: '', power: '', size: '500 × 500 mm', photo: null, panelW: 500, panelH: 500, pitch: 2.976 },
];
// One of each kind of speaker, so sound can be planned before the real models are typed in (typical coverage figures).
export const GENERIC_SND = [
  ['Line array', 100, 10, 138, 35], ['Subwoofer', 360, 360, 135, 25], ['Point source top', 90, 50, 132, 20], ['Front fill', 100, 60, 124, 8],
  ['Delay', 90, 50, 130, 15], ['Wedge monitor', 60, 60, 128, 4], ['Side fill', 90, 50, 132, 10], ['Drum fill', 90, 50, 132, 4],
].map(([type, coverageH, coverageV, maxSpl, throwM]) => ({ id: 'gen-' + type.toLowerCase().replace(/ /g, '-'), brand: 'Generic', model: type, type, desc: 'Typical figures. Edit it, or add your own model.', weight: '', power: '', size: '', photo: null, coverageH, coverageV, maxSpl, throw: throwM }));
const SEEDS = { 'oneplot:snd-library': GENERIC_SND, 'oneplot:led-library': COMPANY_LED, 'oneplot:lx-library': COMPANY_LX };

// Adds company items to a library once each. If you delete one, it stays deleted.
// New company items added in a later version are still added.
async function loadSeeded(key) {
  const seeds = SEEDS[key];
  let list;
  try { list = clean(key, await get(key)); } catch { return memory[key] || seeds || []; } // can't be read just now: show the company gear, save nothing over yours
  memory[key] = list;
  if (!seeds) return list;
  // Company items saved by an older version: add the optics they did not have yet.
  let changed = false;
  list = list.map((l) => { const d = seeds.find((x) => x.id === l.id); if (d && d.optics && !l.optics) { changed = true; return { ...l, optics: d.optics }; } return l; });
  if (changed) await save(key, (cur) => cur.map((l) => { const d = seeds.find((x) => x.id === l.id); return d && d.optics && !l.optics ? { ...l, optics: d.optics } : l; }));
  const idsKey = key + ':seeded-ids';
  let done;
  try { done = await get(idsKey); } catch { /* ignore */ }
  done = Array.isArray(done) ? done : memory[idsKey];
  if (!done) {
    // Older versions only kept a yes/no flag (LED panels).
    let old = memory[key + ':seeded'];
    try { old = old || (await get(key + ':seeded')); } catch { /* ignore */ }
    done = old && key === 'oneplot:led-library' ? COMPANY_LED.map((d) => d.id) : [];
  }
  const add = seeds.filter((d) => !done.includes(d.id) && !list.some((l) => l.id === d.id));
  const ids = [...new Set([...done, ...seeds.map((d) => d.id)])];
  memory[idsKey] = ids;
  if (!add.length && seeds.every((d) => done.includes(d.id))) return list;
  // the gear and the note "already added" are saved together, so a failed save never loses the company gear
  const put = (cur) => [...add.filter((d) => !cur.some((l) => l.id === d.id)), ...cur];
  memory[key] = put(memory[key]);
  try { await transaction(async (st, ask) => { const cur = await ask(st.get(key)); st.put(put(Array.isArray(cur) ? cur : []), key); st.put(ids, idsKey); }); } catch { /* tried again next time OnePlot opens */ }
  return [...add, ...list];
}

export function useLibrary(key = 'oneplot:lx-library') {
  const [library, setLibrary] = useState(null);
  useEffect(() => {
    let off = false;
    const read = () => loadSeeded(key).then((l) => { if (!off) setLibrary(l); });
    read();
    const stop = onTabs((m) => { if (m.type === 'library' && m.key === key && m.tab !== TAB) read(); }); // changed in another tab
    return () => { off = true; stop(); };
  }, [key]);
  const update = useCallback((fn) => {
    setLibrary((cur) => fn(cur || []));
    save(key, fn);
  }, [key]);
  return { library: library || [], loaded: library !== null, update };
}

/** All three libraries as saved (for project files made from the start page). */
export async function readLibraries() {
  const [lx, sound, led] = await Promise.all(['oneplot:lx-library', 'oneplot:snd-library', 'oneplot:led-library'].map((k) => loadSeeded(k)));
  return { lx, sound, led };
}
/** Put gear that came inside a project file into this device's libraries (what is already there stays as it is). */
export async function addGear(gear) {
  if (!gear) return;
  for (const [key, kind] of Object.entries(KIND)) {
    if (!(gear[kind] || []).length) continue;
    await loadSeeded(key); // company gear first
    await save(key, (cur) => [...cur, ...gear[kind].filter((g) => !cur.some((l) => l.id === g.id))]);
  }
}

// Shrink an uploaded photo to max 600 px so the library stays small and fast.
export function shrinkPhoto(file, max = 600) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      if (file.type === 'image/svg+xml') { resolve({ url: reader.result, before: file.size, after: file.size }); return; }
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * s));
        c.height = Math.max(1, Math.round(img.height * s));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const url = c.toDataURL('image/webp', 0.85);
        resolve({ url, before: file.size, after: Math.round(url.length * 0.75) });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

// A single saved setting shared by every project (e.g. the company logo for exports).
export function useSetting(key, fallback = null) {
  const [value, setValue] = useState(undefined);
  useEffect(() => {
    let alive = true;
    (async () => {
      let v = memory[key];
      try { const got = await get(key); if (got !== undefined) v = got; } catch { /* ignore */ }
      if (alive) setValue(v === undefined ? fallback : v);
    })();
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const update = useCallback((v) => {
    memory[key] = v;
    setValue(v);
    set(key, v).catch(() => reportSaveProblem('That setting could not be saved on this device.'));
  }, [key]);
  return [value === undefined ? fallback : value, update, value !== undefined];
}
