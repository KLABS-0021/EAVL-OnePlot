// Start page: recent projects and the New project form.
import { DateField, RevField } from './InfoFields.jsx';
import { useEffect, useRef, useState } from 'react';
import { listProjects, loadProject, saveProject, deleteProject, storageOk, tidyFiles } from '../store/storage.js';
import { createProject } from '../model/project.js';
import { askConfirm } from './Dialog.jsx';
import Logo from './Logo.jsx';
import NumInput from './NumInput.jsx';
import { projectToFile, projectFromFile, gearFromFile } from '../store/projectFile.js';
import { addGear, readLibraries } from '../store/library.js';
import { onTabs } from '../store/db.js';
import { saveFile, safeName } from '../export/download.js';
import Backdrop from './Backdrop.jsx';

export default function StartPage({ onOpen, note = '' }) {
  const [projects, setProjects] = useState([]);
  const [showNew, setShowNew] = useState(false);
  const [q, setQ] = useState('');
  const [fileErr, setFileErr] = useState(note);
  const fileRef = useRef(null);

  const refresh = () => listProjects().then(setProjects, () => setFileErr('Your projects could not be read just now. Reload the page to try again.'));
  useEffect(() => { refresh(); tidyFiles(); return onTabs((m) => { if (m.type === 'project') refresh(); }); }, []);

  async function open(id) {
    setFileErr('');
    try {
      const p = await loadProject(id);
      if (p) onOpen(p); else setFileErr('That project is not on this device any more.');
    } catch { setFileErr('That project could not be read just now. Please try again.'); }
  }
  // A project that could not be saved still opens; the editor says so and keeps trying.
  async function start(p) { let q = p, unsaved = false; try { q = await saveProject(p); } catch { unsaved = true; } onOpen(q, { unsaved }); }
  async function remove(p) {
    if (!(await askConfirm(`Delete "${p.event}"? This cannot be undone.`, 'Delete'))) return;
    try { await deleteProject(p.id); } catch { setFileErr('That project could not be deleted. Please try again.'); }
    refresh();
  }

  // Open a project file (from email, WhatsApp, Drive…) as a new project on this device
  async function openFile(e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setFileErr('');
    try {
      const text = await f.text(), p = projectFromFile(text);
      await addGear(gearFromFile(text)); // the lights, speakers and panels it uses
      await start(p);
    } catch (err) { setFileErr(err.message || 'Could not open that file.'); }
  }
  async function saveAsFile(meta) {
    setFileErr('');
    try {
      const p = await loadProject(meta.id);
      if (!p) { setFileErr('That project is not on this device any more.'); return; }
      await saveFile(new Blob([projectToFile(p, await readLibraries())], { type: 'application/json' }), `${safeName(p.info && p.info.event)}.oneplot.json`);
    } catch { setFileErr('The file could not be made. Please try again.'); }
  }

  const shown = projects.filter((p) => !q || (p.event + ' ' + p.venue).toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="start">
      <header className="topbar">
        <Logo />
        <div className="grow" />
        <input className="search" placeholder="Search projects or venues" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search projects" />
      </header>
      <main className="start-main">
        <section className="hero">
          <div>
            <h1>Plan a new event</h1>
            <p>One plot for lighting, sound and LED. Enter the event details and go straight to the plot.</p>
          </div>
          <div className="hero-actions">
            <button className="btn primary big" onClick={() => setShowNew(true)}>+ New project</button>
            <button className="btn big" onClick={() => fileRef.current && fileRef.current.click()}>Open project file</button>
            <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={openFile} aria-label="Project file" />
          </div>
        </section>
        {fileErr && <p className="error">{fileErr}</p>}
        {!storageOk() && <p className="warn">This browser is blocking storage, so projects will be lost when you close the page.</p>}
        <section>
          <h2>Recent projects</h2>
          {shown.length === 0 ? (
            <div className="empty">No projects yet. Click <b>+ New project</b> to start.</div>
          ) : (
            <div className="cards">
              {shown.map((p) => (
                <div key={p.id} className="card">
                  <button className="card-open" onClick={() => open(p.id)}>
                    <b>{p.event}</b>
                    <span>{p.venue || 'No venue name'}</span>
                    <span className="muted">{p.date || 'No date'} · {p.pax || 0} pax</span>
                    <span className="muted small">Edited {new Date(p.updatedAt).toLocaleString()}</span>
                  </button>
                  <div className="card-actions">
                    <button className="btn small" onClick={() => saveAsFile(p)} title="Save this project as a file to share or back up">Save file</button>
                    <button className="btn small danger" onClick={() => remove(p)}>Delete</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
      {showNew && <NewProject onCancel={() => setShowNew(false)} onCreate={(info) => start(createProject(info))} />}
    </div>
  );
}

function NewProject({ onCancel, onCreate }) {
  const [f, setF] = useState({ event: '', venue: '', date: '', pax: 300, designer: '', revision: 'V1.0' });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  function submit(e) {
    e.preventDefault();
    if (!f.event.trim()) return setErr('Please type the event name.');
    const pax = parseInt(f.pax, 10);
    if (!(pax >= 0)) return setErr('Pax must be a number (0 or more).');
    onCreate({ ...f, event: f.event.trim(), venue: f.venue.trim(), pax });
  }

  return (
    <Backdrop onMouseDown={onCancel}>
      <form className="dialog" onSubmit={submit} onMouseDown={(e) => e.stopPropagation()}>
        <h2>New project</h2>
        <label>Event name<input autoFocus value={f.event} onChange={set('event')} placeholder="e.g. Gala Dinner" /></label>
        <label>Venue<input value={f.venue} onChange={set('venue')} placeholder="e.g. Grand Ballroom" /></label>
        <div className="row2">
          <DateField label="Event date" value={f.date} onChange={(d) => setF((q) => ({ ...q, date: d }))} />
          <label>Pax<NumInput min="0" presets={[50, 100, 200, 300, 500, 800, 1000, 1500, 2000, 5000]} value={f.pax} onChange={set('pax')} /></label>
        </div>
        <div className="row2">
          <label>Designer / plotter<input value={f.designer} onChange={set('designer')} placeholder="Your name" /></label>
          <RevField value={f.revision} onChange={(r) => setF((q) => ({ ...q, revision: r }))} />
        </div>
        <p className="muted">Room shape, stage and seating are set in the Venue panel of the plot.</p>
        {err && <p className="error">{err}</p>}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onCancel}>Cancel</button>
          <button type="submit" className="btn primary">Create &amp; open plot →</button>
        </div>
      </form>
    </Backdrop>
  );
}
