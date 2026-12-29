// Revision and date of a plan, written the same way everywhere.

/** What was typed → how it is written: "1" → V1.0, "v1.2" → V1.2. Anything else (Rev A, FINAL) stays as typed. */
export function tidyRev(text) {
  const s = String(text ?? '').trim();
  const m = /^v?\s*(\d+)(?:[.,](\d+))?$/i.exec(s);
  return m ? `V${Number(m[1])}.${m[2] ? Number(m[2]) : 0}` : s;
}
/** The next small revision: V1.0 → V1.1. An old letter revision (A) starts at V1.0. */
export function nextRev(rev) {
  const m = /^V(\d+)\.(\d+)$/.exec(tidyRev(rev));
  return m ? `V${m[1]}.${Number(m[2]) + 1}` : 'V1.0';
}
/** For titles: "V1.1", or "Rev A" for old letters. */
export const revText = (rev) => { const r = tidyRev(rev); return !r ? '' : /^V\d/.test(r) ? r : `Rev ${r}`; };

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const two = (n) => String(n).padStart(2, '0');
export const isoDate = (y, m, d) => `${y}-${two(m + 1)}-${two(d)}`;
export function parseDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? { y: Number(m[1]), m: Number(m[2]) - 1, d: Number(m[3]) } : null;
}
export function dateText(iso) {
  const p = parseDate(iso); if (!p) return iso ? String(iso) : '';
  return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(p.y, p.m, p.d).getDay()]} ${p.d} ${MONTHS[p.m].slice(0, 3)} ${p.y}`;
}
/** Six weeks to show for a month, Monday first: [{ iso, d, out }]. */
export function monthGrid(y, m) {
  const lead = (new Date(y, m, 1).getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => { const t = new Date(y, m, 1 - lead + i); return { iso: isoDate(t.getFullYear(), t.getMonth(), t.getDate()), d: t.getDate(), out: t.getMonth() !== m }; });
}
