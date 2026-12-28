// Top level: shows the Start page, or the Editor for an open project.
import { useEffect, useState } from 'react';
import StartPage from './components/StartPage.jsx';
import Editor from './components/Editor.jsx';
import CrashGuard from './components/CrashScreen.jsx';
import { DialogHost } from './components/Dialog.jsx';
import { loadProject } from './store/storage.js';
import { repairProject } from './store/repair.js';
import { projectToFile } from './store/projectFile.js';
import { saveFile, safeName } from './export/download.js';

const LAST_KEY = 'oneplot:last';
const remember = (id) => { try { if (id) localStorage.setItem(LAST_KEY, id); else localStorage.removeItem(LAST_KEY); } catch { /* storage blocked */ } };

export default function App() {
  const [open, setOpen] = useState(null); // { project, unsaved, note, raw }
  const [ready, setReady] = useState(false);
  const [startNote, setStartNote] = useState('');

  function openProject(raw, { unsaved = false } = {}) {
    const { project, dropped } = repairProject(raw);
    if (!project) { remember(null); setOpen(null); setStartNote('That project is damaged and could not be opened. It is still in the list.'); return; }
    remember(project.id);
    setStartNote('');
    setOpen({ project, unsaved, raw, note: dropped ? `${dropped} damaged part${dropped > 1 ? 's' : ''} of this project had to be left out. Please check the plan.` : '' });
  }
  function close() { remember(null); setOpen(null); }

  // Reopen the last project you had open.
  useEffect(() => {
    let lastId = null;
    try { lastId = localStorage.getItem(LAST_KEY); } catch { /* storage blocked */ }
    (lastId ? loadProject(lastId) : Promise.resolve(null))
      .then((p) => { if (p) openProject(p); }, () => setStartNote('Your last project could not be read just now. Open it from the list.'))
      .then(() => setReady(true));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return null;
  return (
    <>
      {open ? (
        <CrashGuard key={open.project.id} onCrash={() => remember(null)} onHome={close}
          onFile={() => saveFile(new Blob([projectToFile(open.raw)], { type: 'application/json' }), `${safeName(open.project.info.event)}.oneplot.json`)}>
          <Editor initial={open.project} unsaved={open.unsaved} note={open.note} onClose={close} onOpenProject={openProject} />
        </CrashGuard>
      ) : <StartPage onOpen={openProject} note={startNote} />}
      <DialogHost />
    </>
  );
}
