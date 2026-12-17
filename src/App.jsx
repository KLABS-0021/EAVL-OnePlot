// Top level: shows the Start page, or the Editor for an open project.
import { useEffect, useState } from 'react';
import StartPage from './components/StartPage.jsx';
import Editor from './components/Editor.jsx';
import { DialogHost } from './components/Dialog.jsx';
import { loadProject } from './store/storage.js';

const LAST_KEY = 'oneplot:last';

export default function App() {
  const [project, setProject] = useState(null);
  const [ready, setReady] = useState(false);

  // Reopen the last project you had open.
  useEffect(() => {
    let lastId = null;
    try { lastId = localStorage.getItem(LAST_KEY); } catch { /* storage blocked */ }
    (lastId ? loadProject(lastId) : Promise.resolve(null)).then((p) => { if (p) setProject(p); setReady(true); });
  }, []);

  function open(p) {
    try { localStorage.setItem(LAST_KEY, p.id); } catch { /* ignore */ }
    setProject(p);
  }
  function close() {
    try { localStorage.removeItem(LAST_KEY); } catch { /* ignore */ }
    setProject(null);
  }

  if (!ready) return null;
  return (
    <>
      {project ? <Editor key={project.id} initial={project} onClose={close} /> : <StartPage onOpen={open} />}
      <DialogHost />
    </>
  );
}
