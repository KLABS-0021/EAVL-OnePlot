// The fixture library is shared by every project (saved once, reused in every show).
import { get, set } from 'idb-keyval';
import { useCallback, useEffect, useState } from 'react';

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
const SEEDS = { 'oneplot:led-library': COMPANY_LED };

async function loadSeeded(key) {
  const list = await load(key);
  const seeds = SEEDS[key];
  if (!seeds) return list;
  const flag = key + ':seeded';
  let done = memory[flag];
  try { done = done || (await get(flag)); } catch { /* ignore */ }
  if (done) return list;
  const next = [...seeds.filter((d) => !list.some((l) => l.id === d.id)), ...list];
  memory[flag] = true;
  try { await set(flag, true); } catch { /* ignore */ }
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
