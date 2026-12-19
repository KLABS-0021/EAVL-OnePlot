// Export: one full PDF (all pages), LED pixel maps and a quick plot picture.
import { useMemo, useRef, useState } from 'react';
import { useSetting } from '../store/library.js';
import { exportPlan } from '../export/lists.js';
import { wallSpec } from '../model/led.js';
import { toPng } from '../export/plotImage.js';
import { buildPdf, plotPngBlob } from '../export/pdf.js';
import { pixelMapBlob } from '../export/pixelMap.js';
import { saveFile, safeName } from '../export/download.js';
import PdfPreview from './PdfPreview.jsx';
import Backdrop from './Backdrop.jsx';

const DEPT_NAMES = { all: 'Combined', lx: 'Lighting', sound: 'Sound', led: 'LED' };

export default function ExportDialog({ data, dept, change, commit, onClose }) {
  const { project, ledLib } = data;
  const [logo, setLogo] = useSetting('oneplot:logo', null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [preview, setPreview] = useState(null); // { blob, titles }
  const fileRef = useRef(null);
  const plan = useMemo(() => exportPlan({ ...data, fixtures: data.fixtures.filter((f) => f.placed && f.placed.pos !== 'Parking') }), [data]);
  const parked = data.fixtures.filter((f) => !f.placed || f.placed.pos === 'Parking').length;
  const base = safeName(project.info.event) + (project.info.revision ? `_Rev${safeName(project.info.revision)}` : '');

  async function run(label, fn) {
    setBusy(label); setErr(''); setMsg('');
    try { await fn(); } catch (e) { setErr(e.message || String(e)); }
    setBusy('');
  }

  const onLogo = (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const r = new FileReader();
    r.onload = () => run('Reading logo…', async () => { setLogo(await toPng(r.result, 800)); setMsg('Logo saved. It will be on every export.'); });
    r.readAsDataURL(f);
  };

  const pdfName = `${base}_OnePlot.pdf`;
  const make = () => buildPdf(data, { logo, onProgress: (t) => setBusy(`Drawing ${t.toLowerCase()}…`) });
  const pdf = () => run('Making the PDF…', async () => {
    const { blob } = await make();
    await saveFile(blob, pdfName);
    setMsg(`PDF ready (${Math.round(blob.size / 1024)} KB).`);
  });
  const previewPdf = () => run('Making the preview…', async () => { setPreview(await make()); });
  const savePreview = () => run('Saving…', async () => {
    await saveFile(preview.blob, pdfName);
    setPreview(null);
    setMsg(`PDF saved (${Math.round(preview.blob.size / 1024)} KB).`);
  });
  const png = () => run('Making the picture…', async () => {
    const blob = await plotPngBlob(dept, data);
    await saveFile(blob, `${base}_${DEPT_NAMES[dept]}_plot.png`);
    setMsg('Plot picture ready.');
  });
  const pixmap = (w) => run('Making the pixel map…', async () => {
    const blob = await pixelMapBlob(w, ledLib);
    await saveFile(blob, `${base}_${safeName(w.name)}_pixelmap.png`);
    setMsg(`Pixel map for ${w.name} ready.`);
  });

  return (
    <Backdrop onMouseDown={busy || preview ? undefined : onClose}>
      <div className="dialog export-dlg" role="dialog" aria-label="Export" onMouseDown={(e) => e.stopPropagation()}>
        <div className="dlg-head">
          <h2>Export</h2>
          <span className="muted">A4 landscape · {project.info.event}</span>
          <div className="grow" />
          <button className="btn" onClick={onClose} disabled={!!busy}>Close</button>
        </div>

        <section className="ex-sec">
          <h3>Company logo</h3>
          <div className="ex-logo">
            <div className="ex-logo-box">{logo ? <img src={logo.url} alt="Company logo" /> : <span className="muted">No logo yet</span>}</div>
            <div>
              <p className="muted small">Upload the Echelon AVL logo once. It goes on every plot and list, in every project.</p>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={onLogo} aria-label="Upload logo" />
              <button className="btn small" onClick={() => fileRef.current.click()} disabled={!!busy}>{logo ? 'Change logo' : 'Upload logo'}</button>
              {logo && <button className="btn small ghost" onClick={() => setLogo(null)} disabled={!!busy}>Remove</button>}
            </div>
          </div>
        </section>

        <section className="ex-sec">
          <h3>Notes on the plot</h3>
          <textarea className="ex-notes" rows={3} placeholder="e.g. Power from DB 2 stage left. Load-in 8am. Rigging by venue." value={project.info.notes || ''}
            onChange={(e) => change((p) => ({ ...p, info: { ...p.info, notes: e.target.value } }), false)} onBlur={() => commit()} />
        </section>

        <section className="ex-sec">
          <h3>Full PDF</h3>
          <ol className="ex-pages">{plan.map((p) => <li key={p.id}>{p.label}</li>)}</ol>
          <p className="muted small">Departments with nothing in them are left out. Long lists run onto extra pages.{parked ? ` ${parked} parked light${parked === 1 ? ' is' : 's are'} not rigged yet, so ${parked === 1 ? 'it is' : 'they are'} left out.` : ''}</p>
          <div className="ex-row">
            <button className="btn primary" onClick={previewPdf} disabled={!!busy}>Preview PDF</button>
            <button className="btn" onClick={pdf} disabled={!!busy}>Download without preview</button>
          </div>
        </section>

        <section className="ex-sec">
          <h3>LED pixel maps</h3>
          {project.led.walls.length === 0 && <p className="muted small">No LED walls yet.</p>}
          <div className="ex-row">
            {project.led.walls.map((w) => {
              const s = wallSpec(w, ledLib);
              return <button key={w.id} className="btn small" onClick={() => pixmap(w)} disabled={!!busy || !s.ok}>{w.name} · {s.pxW} × {s.pxH} px PNG</button>;
            })}
          </div>
        </section>

        <section className="ex-sec">
          <h3>Quick picture</h3>
          <button className="btn small" onClick={png} disabled={!!busy}>{DEPT_NAMES[dept]} plot as PNG</button>
          <span className="muted small"> (the department you're in now)</span>
        </section>

        {busy && <p className="ex-status">⏳ {busy}</p>}
        {msg && !busy && <p className="ex-status ok">✓ {msg}</p>}
        {err && <p className="error">⚠ {err}</p>}
      </div>
      {preview && <PdfPreview blob={preview.blob} titles={preview.titles} fileName={pdfName} onSave={savePreview} onClose={() => setPreview(null)} />}
    </Backdrop>
  );
}
