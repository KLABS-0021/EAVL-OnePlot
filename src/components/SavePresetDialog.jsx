// LX → Save as preset: keep the rig you built (trusses, lights, positions, focus and colours) as a preset.
// Shared with the team when OnePlot is opened from Claude; otherwise saved on this device.
import { useEffect, useState } from 'react';
import { MOUNTS } from '../model/presets.js';
import { useSavedPresets } from '../store/teamPresets.js';
import Backdrop from './Backdrop.jsx';

export default function SavePresetDialog({ defaultMount = 'flown', lights = 0, onSave, onClose }) {
  const saved = useSavedPresets();
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [mount, setMount] = useState(defaultMount);
  const [share, setShare] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState('');
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const teamOK = saved.teamOn && saved.me.canWrite;

  async function save() {
    if (!name.trim()) { setErr('Give the preset a name.'); return; }
    setBusy(true); setErr('');
    try {
      const rec = onSave({ name: name.trim().slice(0, 60), note: note.trim().slice(0, 140), mount });
      const r = await saved.save(rec, share && teamOK);
      setDone(r.team ? `Saved for the team as “${rec.name}”.` : `Saved on this device as “${rec.name}”.`);
    } catch (x) {
      setErr(x && x.code === 'quota_exceeded' ? 'The team preset list is full. Delete some old presets first.' : x && x.code === 'invalid_argument' ? 'You can view this OnePlot but not save to the team list. Ask the owner for edit access, or save on this device.' : 'Could not save the preset. Try again.');
    }
    setBusy(false);
  }

  return (
    <Backdrop onMouseDown={onClose}>
      <div className="dialog" role="dialog" aria-label="Save as preset" onMouseDown={(e) => e.stopPropagation()}>
        <h2>Save as preset</h2>
        {done ? (
          <>
            <p>{done}</p>
            <p className="muted small">Find it in LX → Light presets → Team & my presets. It fits itself to the stage of any project.</p>
            <div className="dialog-actions"><button className="btn primary" onClick={onClose}>Done</button></div>
          </>
        ) : (
          <>
            <p className="muted small">Saves the trusses, all {lights} lights, where they hang, where they point and their colours. Positions are kept relative to the stage, so the preset fits a bigger or smaller stage later.</p>
            <label className="field">Name<input autoFocus value={name} maxLength={60} placeholder="e.g. KLCC Gala — 2 goalposts" onChange={(e) => setName(e.target.value)} /></label>
            <label className="field">Note (optional)<input value={note} maxLength={140} placeholder="What it's good for" onChange={(e) => setNote(e.target.value)} /></label>
            <span className="small">List</span>
            <div className="seg settings-seg" role="group" aria-label="Which list">
              {MOUNTS.map(([id, label]) => <button key={id} className={mount === id ? 'on' : ''} onClick={() => setMount(id)}>{label}</button>)}
            </div>
            {saved.teamOn
              ? <label className="check"><input type="checkbox" checked={share && teamOK} disabled={!teamOK} onChange={(e) => setShare(e.target.checked)} /> Share with the team {teamOK ? '(everyone who can open this OnePlot sees it)' : '(you have view-only access, so it saves on this device)'}</label>
              : <p className="muted small">It will be saved on this device. Open OnePlot from Claude to share presets with the team.</p>}
            {err && <p className="error small">{err}</p>}
            <div className="dialog-actions">
              <button className="btn" onClick={onClose}>Cancel</button>
              <button className="btn primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save preset'}</button>
            </div>
          </>
        )}
      </div>
    </Backdrop>
  );
}
