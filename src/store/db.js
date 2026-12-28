// The browser's own storage (IndexedDB), used by everything that is saved on this device.
// Reads and writes that fail say so (they throw): nothing here ever pretends that something was saved.
import { createStore, get, set, del, keys, promisifyRequest } from 'idb-keyval';

export { get, set, del, keys };
let own = null;
const store = (mode, cb) => (own = own || createStore('keyval-store', 'keyval'))(mode, cb); // the same place idb-keyval uses

/** Several reads and writes that all happen, or none: fn(store, ask) with ask(request) → its answer. */
export function transaction(fn) {
  return store('readwrite', (s) => new Promise((ok, bad) => {
    let out, err = null;
    const tx = s.transaction;
    tx.oncomplete = () => ok(out);
    tx.onabort = tx.onerror = () => bad(err || tx.error || new Error('Not saved'));
    Promise.resolve(fn(s, promisifyRequest)).then((v) => { out = v; }, (e) => { err = e; try { tx.abort(); } catch { bad(e); } });
  }));
}
/** Change one saved value in a single step, so two tabs can't undo each other. */
export const update = (key, fn) => transaction(async (s, ask) => { const v = fn(await ask(s.get(key))); s.put(v, key); return v; });

/** Is there any storage at all? (private windows and some settings block it) */
let probe = null;
export const canStore = () => (probe = probe || (async () => { try { await get('oneplot:index'); return true; } catch { probe = null; return false; } })());

// ---------- telling the other tabs ----------
export const TAB = Math.random().toString(36).slice(2);
let bus = null;
try { bus = typeof BroadcastChannel !== 'undefined' && typeof window !== 'undefined' ? new BroadcastChannel('oneplot') : null; } catch { /* old browser */ }
const ears = new Set();
if (bus) bus.onmessage = (e) => ears.forEach((f) => f(e.data || {}));
export const tellTabs = (msg) => { try { if (bus) bus.postMessage(msg); } catch { /* ignore */ } };
export const onTabs = (f) => { ears.add(f); return () => ears.delete(f); };

// ---------- one place that knows when a library / setting could not be saved ----------
const watchers = new Set();
let waiting = null; // said before anyone was there to show it
export const reportSaveProblem = (what) => { if (watchers.size) watchers.forEach((f) => f(what)); else waiting = what; };
export const onSaveProblem = (f) => { watchers.add(f); if (waiting) { f(waiting); waiting = null; } return () => watchers.delete(f); };

/** Old files nobody uses any more (kept a day, so Undo and other open tabs still find them). */
export const DAY = 86400000;
export const keyAge = (key, now = Date.now()) => { const m = /:(?:song)?([0-9a-z]{8})[0-9a-z]*$/.exec(key); const t = m ? parseInt(m[1], 36) : NaN; return Number.isFinite(t) && t > 1.6e12 && t < now + DAY ? now - t : 0; };
