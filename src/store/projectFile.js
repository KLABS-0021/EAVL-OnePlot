// Project files: save a whole plot as one file, and open it again on any device.
// The file is plain JSON, so it can be emailed, put on WhatsApp or kept in Google Drive.
import { newId } from '../model/project.js';
import { repairProject, goodGear } from './repair.js';

const APP = 'OnePlot';
const OLD_APPS = ['EAVL OnePlot']; // files saved before the rename still open

/** The library entries a project uses, so its file works on a device that doesn't have them. libs = { lx, sound, led } */
export function gearUsed(project, libs = {}) {
  const pick = (list, ids) => (list || []).filter((l) => ids.has(l.id)).map(({ lastUsed, ...l }) => l);
  return {
    lx: pick(libs.lx, new Set(((project.lx && project.lx.groups) || []).map((g) => g.lib))),
    sound: pick(libs.sound, new Set(((project.sound && project.sound.items) || []).map((i) => i.libId))),
    led: pick(libs.led, new Set(((project.led && project.led.walls) || []).map((w) => w.libId))),
  };
}
/** The gear inside a project file (entries that make no sense are left out). */
export function gearFromFile(text) {
  let g; try { g = JSON.parse(text).gear; } catch { return null; }
  if (!g || typeof g !== 'object') return null;
  const take = (k) => (Array.isArray(g[k]) ? g[k].filter((l) => goodGear(k, l)) : []);
  return { lx: take('lx'), sound: take('sound'), led: take('led') };
}

export function projectToFile(project, libs) {
  const { rev, savedBy, ...clean } = project;
  return JSON.stringify({ app: APP, kind: 'project', version: 1, savedAt: new Date().toISOString(), project: clean, ...(libs ? { gear: gearUsed(project, libs) } : {}) }, null, 2);
}

/** Read a project file. Gets a new id so it never overwrites a project already on this device. */
export function projectFromFile(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('This file is not a OnePlot project file.'); }
  const p = data && (data.app === APP || OLD_APPS.includes(data.app)) && data.kind === 'project' ? data.project : null;
  if (!p || typeof p !== 'object') throw new Error('This file is not a OnePlot project file.');
  if (!p.info || !p.venue || !(Number(p.venue.width) > 0) || !(Number(p.venue.length) > 0)) throw new Error('This OnePlot file is too damaged to open. Ask for a new copy of it.');
  const now = new Date().toISOString();
  const { rev, savedBy, ...body } = p;
  const r = repairProject({ ...body, id: newId('p'), createdAt: now, updatedAt: now });
  if (!r.project) throw new Error('This OnePlot file is too damaged to open. Ask for a new copy of it.');
  return r.project;
}
