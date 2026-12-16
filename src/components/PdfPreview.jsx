// Shows the exact PDF before saving: every page, a page list to jump to, zoom, Save PDF.
// Uses pdf.js (legacy build, works on older iPads / phones), loaded only when you preview.
import { useEffect, useRef, useState } from 'react';

let pdfjsPromise = null;
export function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = Promise.all([
      import('pdfjs-dist/legacy/build/pdf.min.mjs'),
      import('pdfjs-dist/legacy/build/pdf.worker.min.mjs'),
    ]).then(([lib, worker]) => {
      // Run pdf.js on the page itself (no separate worker file), so it works offline and inside Claude.
      globalThis.pdfjsWorker = worker;
      return lib;
    });
  }
  return pdfjsPromise;
}

export default function PdfPreview({ blob, titles, fileName, onSave, onClose }) {
  const [pages, setPages] = useState([]); // [{url, w, h}]
  const [total, setTotal] = useState(0);
  const [err, setErr] = useState('');
  const [zoom, setZoom] = useState(1);
  const [current, setCurrent] = useState(0);
  const scroller = useRef(null);
  const refs = useRef([]);
  const lock = useRef(0); // timer while a jump is scrolling

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const lib = await loadPdfjs();
        const data = new Uint8Array(await blob.arrayBuffer());
        const task = lib.getDocument({ data, isEvalSupported: false, useSystemFonts: true });
        const pdf = await task.promise;
        if (!alive) return;
        setTotal(pdf.numPages);
        const scale = Math.min(2.2, Math.max(1.4, (window.devicePixelRatio || 1) * 1.1));
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const vp = page.getViewport({ scale });
          const c = document.createElement('canvas');
          c.width = Math.round(vp.width); c.height = Math.round(vp.height);
          await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp }).promise;
          const url = c.toDataURL('image/png');
          if (!alive) return;
          setPages((cur) => [...cur, { url, w: c.width, h: c.height }]);
        }
        try { await task.destroy(); } catch { /* already closed */ }
      } catch (e) {
        if (alive) setErr(e.message || String(e));
      }
    })();
    return () => { alive = false; };
  }, [blob]);

  // Which page is on screen: the one that fills most of the view.
  // Right after a jump, keep the chosen page until the scrolling stops.
  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    if (lock.current) {
      clearTimeout(lock.current);
      lock.current = setTimeout(() => { lock.current = 0; }, 250);
      return;
    }
    const top = el.scrollTop, bottom = top + el.clientHeight;
    let best = 0, bestSeen = -1;
    refs.current.forEach((r, i) => {
      if (!r) return;
      const seen = Math.min(bottom, r.offsetTop + r.offsetHeight) - Math.max(top, r.offsetTop);
      if (seen > bestSeen) { bestSeen = seen; best = i; }
    });
    setCurrent(best);
  };
  const jump = (i) => {
    const r = refs.current[i];
    clearTimeout(lock.current);
    lock.current = setTimeout(() => { lock.current = 0; }, 400);
    if (r && scroller.current) scroller.current.scrollTo({ top: r.offsetTop - 12, behavior: 'smooth' });
    setCurrent(i);
  };

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const n = total || titles.length;
  return (
    <div className="backdrop pv-backdrop">
      <div className="pv" role="dialog" aria-label="PDF preview">
        <div className="pv-head">
          <h2>Preview PDF</h2>
          <span className="muted small">{fileName} · {n} pages · {Math.round(blob.size / 1024)} KB</span>
          <div className="grow" />
          <select className="pv-jump" aria-label="Jump to page" value={current} onChange={(e) => jump(Number(e.target.value))}>
            {titles.map((t, i) => <option key={i} value={i}>{i + 1}. {t}</option>)}
          </select>
          <div className="pv-zoom">
            <button className="btn small" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))}>−</button>
            <span>{Math.round(zoom * 100)}%</span>
            <button className="btn small" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(3, Math.round((z + 0.25) * 100) / 100))}>+</button>
          </div>
          <button className="btn primary" onClick={onSave}>Save PDF</button>
          <button className="btn" onClick={onClose}>Back</button>
        </div>
        <div className="pv-body">
          <nav className="pv-list" aria-label="Pages">
            {titles.map((t, i) => (
              <button key={i} className={'pv-item' + (i === current ? ' on' : '')} onClick={() => jump(i)}>
                <span className="pv-num">{i + 1}</span>
                <span className="pv-title">{t}</span>
              </button>
            ))}
          </nav>
          <div className="pv-pages" ref={scroller} onScroll={onScroll}>
            {err && <p className="error">⚠ Could not show the preview: {err}. You can still use Save PDF.</p>}
            {Array.from({ length: n }, (_, i) => {
              const p = pages[i];
              return (
                <div key={i} className="pv-page" ref={(el) => { refs.current[i] = el; }} style={{ width: `min(${zoom * 100}%, ${Math.round(zoom * 1100)}px)` }}>
                  {p ? <img src={p.url} alt={`Page ${i + 1}: ${titles[i] || ''}`} /> : <div className="pv-wait">Drawing page {i + 1}…</div>}
                  <div className="pv-cap">{i + 1} / {n} · {titles[i]}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
