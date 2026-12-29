// Date with a pop-up calendar, and the revision number (V1.0, V1.1 …), used by New project and the Project panel.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MONTHS, dateText, isoDate, monthGrid, nextRev, parseDate, tidyRev } from '../model/info.js';

export function DateField({ value, onChange, label = 'Date' }) {
  const [at, setAt] = useState(null); // { left, top } while open
  const [page, setPage] = useState({ y: 2027, m: 0 });
  const btn = useRef(null), pop = useRef(null);
  const now = new Date(), today = isoDate(now.getFullYear(), now.getMonth(), now.getDate());
  function open() {
    if (at) { setAt(null); return; }
    const p = parseDate(value) || parseDate(today); setPage({ y: p.y, m: p.m });
    const r = btn.current.getBoundingClientRect(), W = 292, H = 350;
    setAt({ left: Math.max(8, Math.min(window.innerWidth - W - 8, r.left)), top: r.bottom + 6 + H > window.innerHeight ? Math.max(8, r.top - H - 6) : r.bottom + 6 });
  }
  const close = () => { setAt(null); if (btn.current) btn.current.focus(); };
  const turn = (n) => setPage((p) => { const t = new Date(p.y, p.m + n, 1); return { y: t.getFullYear(), m: t.getMonth() }; });
  const take = (iso) => { onChange(iso); close(); };
  useEffect(() => {
    if (!at) return undefined;
    const down = (e) => { if (!pop.current?.contains(e.target) && !btn.current?.contains(e.target)) setAt(null); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    const gone = () => setAt(null);
    document.addEventListener('pointerdown', down, true); window.addEventListener('keydown', key, true); window.addEventListener('resize', gone);
    return () => { document.removeEventListener('pointerdown', down, true); window.removeEventListener('keydown', key, true); window.removeEventListener('resize', gone); };
  }, [at]);
  return (
    <div className="field">{label}
      <button type="button" ref={btn} className="date-btn" aria-label={`${label}: ${dateText(value) || 'not set'}`} aria-haspopup="dialog" aria-expanded={!!at} onClick={open}><span>{dateText(value) || 'Pick a date'}</span><i aria-hidden="true">▾</i></button>
      {at && createPortal(
        <div ref={pop} className="cal" role="dialog" aria-label="Choose a date" style={at} onMouseDown={(e) => e.stopPropagation()}>
          <div className="cal-head"><button type="button" aria-label="Previous month" onClick={() => turn(-1)}>‹</button><b aria-live="polite">{MONTHS[page.m]} {page.y}</b><button type="button" aria-label="Next month" onClick={() => turn(1)}>›</button></div>
          <div className="cal-grid">
            {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <span key={d}>{d}</span>)}
            {monthGrid(page.y, page.m).map((c) => <button type="button" key={c.iso} aria-label={dateText(c.iso)} aria-pressed={c.iso === value} className={(c.out ? 'out' : '') + (c.iso === value ? ' on' : '') + (c.iso === today ? ' today' : '')} onClick={() => take(c.iso)}>{c.d}</button>)}
          </div>
          <div className="cal-foot"><button type="button" onClick={() => take('')}>Clear</button><button type="button" onClick={() => take(today)}>Today</button></div>
        </div>, document.body)}
    </div>
  );
}

export function RevField({ value, onChange }) {
  const next = nextRev(value);
  return (
    <div className="field">Revision
      <span className="rev-row"><input aria-label="Revision" value={value} onChange={(e) => onChange(e.target.value)} onBlur={(e) => { const t = tidyRev(e.target.value) || 'V1.0'; if (t !== value) onChange(t); }} />
        <button type="button" className="btn small" title={`Next revision: ${next}`} aria-label={`Next revision: ${next}`} onClick={() => onChange(next)}>+</button></span>
    </div>
  );
}
