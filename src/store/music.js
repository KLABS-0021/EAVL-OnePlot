// Music library: songs saved on this device (IndexedDB), usable in any project — like the fixture library.
// The project only keeps which song, which 3 minutes of it, and the cues.
import { get, set, del, update } from './db.js';
import { analyse, MAX_SONG_SEC } from '../model/musicCues.js';

const INDEX = 'oneplot:music:index';
export const MAX_SONG_MB = 40;

const arr = (v) => (Array.isArray(v) ? v.filter((s) => s && s.id && s.key) : []);
export async function listSongs() { return arr(await get(INDEX)); }

let ac = null;
const audioCtx = () => (ac = ac || new (window.AudioContext || window.webkitAudioContext)());

/** Read a song file: its length in seconds (throws if the browser can't play it). */
async function decode(blob) {
  const buf = await blob.arrayBuffer();
  return new Promise((ok, bad) => {
    const p = audioCtx().decodeAudioData(buf, ok, () => bad(new Error("This audio file can't be read. Try an MP3 or WAV.")));
    if (p && p.catch) p.catch(() => {});
  });
}

export async function addSong(file) {
  const audio = await decode(file);
  const id = `song${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const key = `oneplot:music:${id}`;
  await set(key, file);
  const dur = Math.round(audio.duration * 100) / 100;
  const song = { id, key, name: file.name.replace(/\.[^.]+$/, ''), mb: Math.round((file.size / 1048576) * 10) / 10, dur, start: 0, end: Math.min(dur, MAX_SONG_SEC) };
  await update(INDEX, (v) => [...arr(v), song]);
  return song;
}
export async function updateSong(id, patch) {
  const list = await update(INDEX, (v) => arr(v).map((s) => (s.id === id ? { ...s, ...patch } : s)));
  return list.find((s) => s.id === id);
}
/** Take a song off the list. The sound itself stays for a while, so Undo can bring it back (restoreSong). */
export async function removeSong(id) { await update(INDEX, (v) => arr(v).filter((x) => x.id !== id)); }
export async function restoreSong(song) { await update(INDEX, (v) => [...arr(v).filter((x) => x.id !== song.id), song]); }
/** Delete the sound of a removed song for good. */
export async function purgeSong(song) {
  if ((await listSongs()).some((x) => x.id === song.id)) return;
  await del(song.key);
  if (urls.has(song.key)) { URL.revokeObjectURL(urls.get(song.key)); urls.delete(song.key); }
}

const urls = new Map();
/** A link the <audio> player can play, or null if the song isn't on this device. */
export async function songUrl(song) {
  if (!song) return null;
  if (urls.has(song.key)) return urls.get(song.key);
  const blob = await get(song.key);
  if (!blob) return null;
  const u = URL.createObjectURL(blob); urls.set(song.key, u); return u;
}

/** Listen to the chosen 3 minutes and work out tempo, parts and cues. */
export async function analyseSong(song) {
  const blob = await get(song.key);
  if (!blob) throw new Error('This song is not on this device any more.');
  const audio = await decode(blob);
  const sr = audio.sampleRate, a = Math.floor(song.start * sr), b = Math.min(audio.length, Math.floor(song.end * sr));
  // mix to mono, and halve the sample rate to keep it quick on phones
  const n = Math.floor((b - a) / 2), mono = new Float32Array(n), chs = [];
  for (let c = 0; c < audio.numberOfChannels; c++) chs.push(audio.getChannelData(c));
  for (let i = 0; i < n; i++) { let v = 0; for (const ch of chs) v += ch[a + i * 2]; mono[i] = v / chs.length; }
  return analyse(mono, sr / 2);
}
