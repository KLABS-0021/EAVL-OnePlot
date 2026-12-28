// Saves projects in the browser (works offline).
// - A save that fails says so (it throws), and the next one simply tries again.
// - Every save has a number (rev). If another tab saved in between, this one stops instead of writing over it.
// - If the browser blocks storage altogether, projects are kept in memory and the app says they are not saved.
import { get, del, keys, set, transaction, canStore, tellTabs, TAB, keyAge, DAY } from './db.js';
import { packDraft, unpackDraft } from './draft.js';

const INDEX_KEY = 'oneplot:index';
const P = 'oneplot:project:', D = 'oneplot:draft:';
const projKey = (id) => P + id;
const memory = new Map();
let blocked = false;

export const storageOk = () => !blocked;
/** Ask once whether this browser can store anything. */
export async function checkStorage() { blocked = !(await canStore()); return !blocked; }

export class SaveConflict extends Error {
  constructor(kind) { super(kind === 'deleted' ? 'This project was deleted in another tab.' : 'This project was changed in another tab.'); this.name = 'SaveConflict'; this.kind = kind; }
}
const meta = (p) => { const i = p.info || {}; return { id: p.id, event: i.event || 'Untitled event', venue: i.venue || '', date: i.date || '', pax: i.pax || 0, updatedAt: p.updatedAt }; };
const good = (x) => x && typeof x === 'object' && typeof x.id === 'string';

export async function listProjects() {
  let idx = [];
  if (!(await checkStorage())) idx = memory.get(INDEX_KEY) || [];
  else {
    idx = await get(INDEX_KEY);
    if (!Array.isArray(idx)) idx = await rebuildIndex(idx !== undefined);
  }
  return idx.filter(good).map((x) => ({ ...x, event: String(x.event || 'Untitled event'), venue: String(x.venue || '') })).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}
// The list is missing or damaged: make it again from the projects themselves.
async function rebuildIndex(damaged) {
  const out = [];
  for (const k of (await keys()).filter((q) => typeof q === 'string' && q.startsWith(P))) { try { const p = await get(k); if (good(p)) out.push(meta(p)); } catch { /* unreadable */ } }
  if (out.length || damaged) await set(INDEX_KEY, out);
  return out;
}

const readDraft = (id) => { try { const t = localStorage.getItem(D + id); return t ? JSON.parse(t) : null; } catch { return null; } };
export const dropDraft = (id) => { try { localStorage.removeItem(D + id); } catch { /* ignore */ } };
/** The page is closing and the last edits may not make it to storage in time: jot them down at once. */
export function keepDraft(project, rev) {
  try { localStorage.setItem(D + project.id, packDraft(project, rev, TAB)); return true; } catch { dropDraft(project.id); return false; }
}

/** Open a project. Edits left over from a page that closed too fast are put back. */
export async function loadProject(id) {
  if (!(await checkStorage())) return memory.get(projKey(id));
  const saved = await get(projKey(id));
  const draft = readDraft(id);
  if (!draft) return saved;
  const have = saved ? Number(saved.rev) || 0 : -1;
  // only when nothing newer was saved (the closing page's own last save doesn't count as newer)
  const p = have === draft.rev || (have === draft.rev + 1 && saved.savedBy === draft.tab) ? unpackDraft(draft, saved) : null;
  if (!p) { dropDraft(id); return saved; }
  try { return await saveProject(p, have); } catch { return { ...p, rev: have }; }
}

/**
 * Save a project. `rev` = the number it had when this tab last read or saved it (left out = a new project).
 * Throws when it could not be saved; a SaveConflict when another tab got there first (force = save anyway).
 */
export async function saveProject(project, rev = 0, { force = false } = {}) {
  const p = { ...project, updatedAt: new Date().toISOString(), savedBy: TAB };
  if (blocked && !(await checkStorage())) {
    p.rev = rev + 1;
    memory.set(projKey(p.id), p);
    memory.set(INDEX_KEY, [...(memory.get(INDEX_KEY) || []).filter((x) => x.id !== p.id), meta(p)]);
    return p;
  }
  await transaction(async (s, ask) => {
    const old = await ask(s.get(projKey(p.id)));
    const have = old ? Number(old.rev) || 0 : 0;
    if (!force && old && have !== rev) throw new SaveConflict('changed');
    if (!force && !old && rev > 0) throw new SaveConflict('deleted');
    p.rev = Math.max(have, rev) + 1;
    s.put(p, projKey(p.id));
    const idx = await ask(s.get(INDEX_KEY));
    s.put([...(Array.isArray(idx) ? idx : []).filter((x) => good(x) && x.id !== p.id), meta(p)], INDEX_KEY);
  });
  dropDraft(p.id);
  tellTabs({ type: 'project', id: p.id, rev: p.rev, tab: TAB });
  return p;
}

const filesOf = (p) => [p && p.led && p.led.video && p.led.video.key, p && p.view3d && p.view3d.model && p.view3d.model.key].filter((k) => typeof k === 'string');

/** Delete a project, and its video / 3D model when no other project uses them. */
export async function deleteProject(id) {
  dropDraft(id);
  if (!(await checkStorage())) { memory.delete(projKey(id)); memory.set(INDEX_KEY, (memory.get(INDEX_KEY) || []).filter((x) => x.id !== id)); return; }
  let mine = [];
  try { mine = filesOf(await get(projKey(id))); } catch { /* unreadable: just delete it */ }
  await transaction(async (s, ask) => {
    s.delete(projKey(id));
    const idx = await ask(s.get(INDEX_KEY));
    if (Array.isArray(idx)) s.put(idx.filter((x) => good(x) && x.id !== id), INDEX_KEY);
  });
  tellTabs({ type: 'project', id, rev: -1, tab: TAB });
  if (mine.length) { try { const used = await usedFiles(); await Promise.all(mine.filter((k) => !used.has(k)).map((k) => del(k))); } catch { /* tidied up later */ } }
}
async function usedFiles() {
  const used = new Set();
  for (const k of (await keys()).filter((q) => typeof q === 'string' && q.startsWith(P))) filesOf(await get(k)).forEach((f) => used.add(f)); // an unreadable project stops the tidy-up: nothing is deleted on a guess
  return used;
}
/** Remove videos, 3D models and songs that nothing uses any more (older than a day). */
export async function tidyFiles() {
  try {
    if (!(await checkStorage())) return 0;
    const all = (await keys()).filter((k) => typeof k === 'string' && /^oneplot:(video|model|music):/.test(k) && k !== 'oneplot:music:index');
    const old = all.filter((k) => keyAge(k) > DAY);
    if (!old.length) return 0;
    const used = await usedFiles();
    const songs = await get('oneplot:music:index');
    (Array.isArray(songs) ? songs : []).forEach((x) => used.add(x.key));
    const gone = old.filter((k) => !used.has(k));
    await Promise.all(gone.map((k) => del(k)));
    return gone.length;
  } catch { return 0; }
}
/** Names of the saved projects that use this song. */
export async function projectsWithSong(songId) {
  const out = [];
  try { for (const x of await listProjects()) { const p = await get(projKey(x.id)); if (p && p.sound && p.sound.music && p.sound.music.songId === songId) out.push({ id: x.id, name: x.event }); } } catch { /* best effort */ }
  return out;
}
