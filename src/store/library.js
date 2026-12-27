// The fixture library is shared by every project (saved once, reused in every show).
import { get, set } from 'idb-keyval';
import { useCallback, useEffect, useState } from 'react';
import { COMPANY_LX } from './companyFixtures.js';

const memory = {};

async function load(key) {
  try { return (await get(key)) || []; } catch { return memory[key] || []; }
}
async function save(key, list) {
  memory[key] = list;
  try { await set(key, list); } catch { /* storage blocked: kept in memory */ }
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
  let list = await load(key);
  const seeds = SEEDS[key];
  if (!seeds) return list;
  // Company items saved by an older version: add the optics they did not have yet.
  let changed = false;
  list = list.map((l) => { const d = seeds.find((x) => x.id === l.id); if (d && d.optics && !l.optics) { changed = true; return { ...l, optics: d.optics }; } return l; });
  if (changed) await save(key, list);
  const idsKey = key + ':seeded-ids';
  let done = memory[idsKey];
  try { done = done || (await get(idsKey)); } catch { /* ignore */ }
  if (!done) {
    // Older versions only kept a yes/no flag (LED panels).
    let old = memory[key + ':seeded'];
    try { old = old || (await get(key + ':seeded')); } catch { /* ignore */ }
    done = old && key === 'oneplot:led-library' ? COMPANY_LED.map((d) => d.id) : [];
  }
  const add = seeds.filter((d) => !done.includes(d.id) && !list.some((l) => l.id === d.id));
  const ids = [...new Set([...done, ...seeds.map((d) => d.id)])];
  memory[idsKey] = ids;
  try { await set(idsKey, ids); } catch { /* ignore */ }
  if (!add.length) return list;
  const next = [...add, ...list];
  await save(key, next);
  return next;
}

export function useLibrary(key = 'oneplot:lx-library') {
  const [library, setLibrary] = useState(null);
  useEffect(() => { loadSeeded(key).then(setLibrary); }, [key]);
  const update = useCallback((fn) => {
    setLibrary((cur) => {
      const next = fn(cur || []);
      save(key, next);
      return next;
    });
  }, [key]);
  return { library: library || [], loaded: library !== null, update };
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
    set(key, v).catch(() => { /* storage blocked: kept in memory */ });
  }, [key]);
  return [value === undefined ? fallback : value, update, value !== undefined];
}
