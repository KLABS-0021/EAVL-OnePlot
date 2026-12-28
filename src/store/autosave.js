// Saves the open project shortly after each change, one save at a time, always the newest version.
// It only says "saved" when the newest edit really is saved. A failed save is tried again every few seconds.
export function makeSaver({ save, rev = 0, project = null, onState = () => {}, delay = 400, retry = 5000 }) {
  let last = project, dirty = false, base = rev, state = 'saved', running = null, timer = null, stopped = false;
  const say = (s, err) => { state = s; if (!stopped) onState({ state: s, full: !!err && (err.name === 'QuotaExceededError' || /quota|space/i.test(err.message || '')), kind: err && err.kind }); };
  const later = (ms) => { clearTimeout(timer); if (!stopped) timer = setTimeout(() => flush(), ms); };

  async function run(force) {
    while (dirty) {
      const p = last;
      dirty = false;
      try { base = (await save(p, base, { force })).rev; } catch (e) {
        dirty = true;
        if (e && e.name === 'SaveConflict') say('conflict', e); else { say('error', e); later(retry); }
        return false;
      }
      force = false;
    }
    say('saved');
    return true;
  }
  /** Save now. → true when everything is saved. */
  async function flush({ force = false } = {}) {
    clearTimeout(timer);
    while (running) await running;
    if (state === 'conflict' && !force) return false;
    if (!dirty) return state === 'saved';
    running = run(force);
    try { return await running; } finally { running = null; }
  }
  return {
    touch(p) { last = p; dirty = true; if (state === 'conflict') return; if (state !== 'error') say('saving'); later(delay); },
    flush,
    adopt(r, p) { base = r; if (p) last = p; dirty = false; clearTimeout(timer); state = 'saved'; },
    fail(kind) { clearTimeout(timer); say('conflict', { kind }); },
    clean: () => !dirty && !running && state === 'saved',
    rev: () => base, state: () => state, last: () => last,
    start() { stopped = false; }, stop() { stopped = true; clearTimeout(timer); },
  };
}
