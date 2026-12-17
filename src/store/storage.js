// Saves projects in the browser's IndexedDB (works offline, holds photos later).
// If the browser blocks storage, it falls back to memory so the app still works.
import { get, set, del } from 'idb-keyval';

const INDEX_KEY = 'oneplot:index';
const projKey = (id) => 'oneplot:project:' + id;
const memory = new Map();
let usable = true;

async function safe(fn, fallback) {
  if (!usable) return fallback();
  try {
    return await fn();
  } catch {
    usable = false;
    return fallback();
  }
}

export const storageOk = () => usable;

export async function listProjects() {
  const idx = await safe(() => get(INDEX_KEY), () => memory.get(INDEX_KEY));
  return (idx || []).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export async function loadProject(id) {
  return safe(() => get(projKey(id)), () => memory.get(projKey(id)));
}

export async function saveProject(project) {
  const p = { ...project, updatedAt: new Date().toISOString() };
  const idx = (await listProjects()).filter((x) => x.id !== p.id);
  idx.push({ id: p.id, event: p.info.event, venue: p.info.venue, date: p.info.date, pax: p.info.pax, updatedAt: p.updatedAt });
  await safe(async () => { await set(projKey(p.id), p); await set(INDEX_KEY, idx); }, () => { memory.set(projKey(p.id), p); memory.set(INDEX_KEY, idx); });
  return p;
}

export async function deleteProject(id) {
  const idx = (await listProjects()).filter((x) => x.id !== id);
  await safe(async () => { await del(projKey(id)); await set(INDEX_KEY, idx); }, () => { memory.delete(projKey(id)); memory.set(INDEX_KEY, idx); });
}
