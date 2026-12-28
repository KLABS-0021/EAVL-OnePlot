// The "last seconds" note: a small copy of the project written the moment the page closes.
// Pictures inside a project are big, so the note only points at them; they are put back from the saved project.
const BIG = 4000;
const tag = (s) => `§pic:${s.length}:${s.slice(0, 40)}:${s.slice(Math.floor(s.length / 2), Math.floor(s.length / 2) + 40)}:${s.slice(-40)}`;

export const packDraft = (project, rev, tab) => JSON.stringify({ rev, tab, at: Date.now(), project }, (k, v) => (typeof v === 'string' && v.length > BIG ? tag(v) : v));

/** The project in the note with its pictures back in place, or null when it can't be trusted. */
export function unpackDraft(draft, saved) {
  const p = draft && draft.project;
  if (!p || !saved || p.id !== saved.id) return null;
  const pics = new Map();
  const find = (v) => { if (typeof v === 'string') { if (v.length > BIG) pics.set(tag(v), v); } else if (v && typeof v === 'object') Object.values(v).forEach(find); };
  find(saved);
  const back = (v) => {
    if (typeof v === 'string') return v.startsWith('§pic:') ? pics.get(v) || null : v; // a picture added in the very last second is the one thing that can be missing
    if (Array.isArray(v)) return v.map(back);
    return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, back(x)])) : v;
  };
  return back(p);
}
