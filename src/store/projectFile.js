// Project files: save a whole plot as one file, and open it again on any device.
// The file is plain JSON, so it can be emailed, put on WhatsApp or kept in Google Drive.
import { newId, normalizeProject } from '../model/project.js';

const APP = 'OnePlot';
const OLD_APPS = ['EAVL OnePlot']; // files saved before the rename still open

export function projectToFile(project) {
  return JSON.stringify({ app: APP, kind: 'project', version: 1, savedAt: new Date().toISOString(), project }, null, 2);
}

/** Read a project file. Gets a new id so it never overwrites a project already on this device. */
export function projectFromFile(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('This file is not a OnePlot project file.'); }
  const p = data && (data.app === APP || OLD_APPS.includes(data.app)) && data.kind === 'project' ? data.project : null;
  if (!p || !p.info || !p.venue || !(Number(p.venue.width) > 0) || !(Number(p.venue.length) > 0)) throw new Error('This file is not a OnePlot project file.');
  const now = new Date().toISOString();
  return normalizeProject({ ...p, id: newId('p'), createdAt: now, updatedAt: now });
}
