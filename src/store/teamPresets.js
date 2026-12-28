// Where saved light presets live.
// - Team presets: in the app's shared database (when OnePlot is opened from Claude, everyone who can
//   open it sees the same list). Anyone who can edit can add; you can delete your own, the owner can
//   delete any.
// - My presets: on this device only (used when the shared database isn't available, e.g. offline).
import { useEffect, useState } from 'react';
import { get, update } from './db.js';
import { goodPreset } from './repair.js';

const LOCAL = 'oneplot:mypresets';
const COL = 'presets';

let dbP = null, userP = null;
const cap = (name) => {
  try { return window.claude && typeof window.claude.use === 'function' ? window.claude.use(name) : Promise.resolve(null); } catch { return Promise.resolve(null); }
};
const getDb = () => (dbP = dbP || cap('db').catch(() => null));
const getUser = () => (userP = userP || cap('user').catch(() => null));

const arr = (v) => (Array.isArray(v) ? v : []);
export async function listLocal() { return arr(await get(LOCAL)).filter(goodPreset); } // damaged ones are skipped
const saveLocal = (rec) => update(LOCAL, (v) => [...arr(v).filter((x) => x && x.id !== rec.id), rec]);
const removeLocal = (id) => update(LOCAL, (v) => arr(v).filter((x) => x && x.id !== id));

const newId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Live list of saved presets: { team, mine, teamOn, loading, error, me, owner, save, remove }. */
export function useSavedPresets() {
  const [team, setTeam] = useState([]);
  const [mine, setMine] = useState([]);
  const [teamOn, setTeamOn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [me, setMe] = useState({ id: null, owner: false, canWrite: true });
  const [names, setNames] = useState({}); // author id → name, resolved fresh (names are never stored)

  useEffect(() => {
    let off = false, unsub = null;
    listLocal().then((l) => { if (!off) setMine(l); }, () => {});
    (async () => {
      const [db, user] = await Promise.all([getDb(), getUser()]);
      if (off) return;
      if (user) {
        const [v, w] = await Promise.all([user.me(), user.can('data.write')]);
        if (!off) setMe({ id: v.id, owner: !!v.isOwner, canWrite: w !== false });
      }
      if (!db) { setLoading(false); return; }
      setTeamOn(true);
      const timer = setTimeout(() => { if (!off) { setLoading(false); setError("The team list can't be reached right now."); } }, 10000);
      unsub = db.collection(COL).orderBy('name').onSnapshot((snap) => {
        if (off) return;
        if (!snap.metadata.fromCache) { clearTimeout(timer); setError(''); }
        setLoading(false);
        setTeam(snap.docs.map((d) => ({ ...d.data(), id: d.id, team: true })).filter(goodPreset));
      }, () => { clearTimeout(timer); if (!off) { setLoading(false); setError('The team list is not available.'); } });
    })();
    return () => { off = true; if (unsub) unsub(); };
  }, []);

  // show who saved each team preset (looked up every time the list changes)
  useEffect(() => {
    const ids = [...new Set(team.map((t) => t.authorId).filter(Boolean))];
    if (!ids.length) return undefined;
    let off = false;
    getUser().then((u) => (u ? u.profiles(ids) : null)).then((ps) => { if (!off && ps) setNames(Object.fromEntries(ids.map((id) => [id, (ps[id] && ps[id].name) || '']))); });
    return () => { off = true; };
  }, [team]);

  async function save(rec, share) {
    const full = { ...rec, id: newId(), authorId: me.id || '' };
    if (share && teamOn) {
      const db = await getDb();
      const { id, ...body } = full;
      await db.collection(COL).doc(id).set(body);
      return { ...full, team: true };
    }
    await saveLocal(full);
    setMine(await listLocal());
    return full;
  }
  async function remove(rec) {
    if (rec.team) { const db = await getDb(); if (db) await db.collection(COL).doc(rec.id).delete(); return; }
    await removeLocal(rec.id);
    setMine(await listLocal());
  }
  const canDelete = (rec) => !rec.team || me.owner || (rec.authorId && rec.authorId === me.id);
  const authorOf = (rec) => (rec.team ? (rec.authorId && rec.authorId === me.id ? 'you' : names[rec.authorId] || 'a teammate') : 'you, on this device');
  return { team, mine, teamOn, loading, error, me, save, remove, canDelete, authorOf };
}
