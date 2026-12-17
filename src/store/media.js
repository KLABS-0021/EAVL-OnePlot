// Client videos for the LED walls. A video is too big to keep inside the project, so it is saved
// on this device (IndexedDB) under its own key; the project only remembers that key and the file name.
import { get, set, del } from 'idb-keyval';

const urls = new Map(); // key → object URL
export const MAX_VIDEO_MB = 300;

export async function saveVideo(file) {
  const key = `oneplot:video:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  await set(key, file);
  return { key, name: file.name, mb: Math.round((file.size / 1048576) * 10) / 10 };
}
export async function videoUrl(key) {
  if (!key) return null;
  if (urls.has(key)) return urls.get(key);
  const blob = await get(key);
  if (!blob) return null;
  const u = URL.createObjectURL(blob);
  urls.set(key, u);
  return u;
}
export async function removeVideo(key) {
  if (!key) return;
  if (urls.has(key)) { URL.revokeObjectURL(urls.get(key)); urls.delete(key); }
  await del(key);
}

// One playing <video> per file, shared by the 3D view and the front views (muted, looping).
const players = new Map();
export function videoPlayer(url) {
  if (!url) return null;
  if (players.has(url)) return players.get(url);
  const v = document.createElement('video');
  v.src = url; v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.crossOrigin = 'anonymous';
  v.play().catch(() => { /* will start on the next tap */ });
  players.set(url, v);
  return v;
}
