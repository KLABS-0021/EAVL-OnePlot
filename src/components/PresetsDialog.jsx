// LX → Light presets: pick a rig, choose a style (or Shuffle), check what it needs, then Apply.
import { useEffect, useMemo, useState } from 'react';
import { PRESETS, STYLES, MOUNTS, mountOf, buildRig } from '../model/presets.js';
import { placeSaved, savedCount } from '../model/savedPresets.js';
import { useSavedPresets } from '../store/teamPresets.js';
import { askConfirm } from './Dialog.jsx';
import Backdrop from './Backdrop.jsx';

export default function PresetsDialog({ venue, stageH = 1, library, hasRig, onApply, onClose }) {
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const [mount, setMount] = useState('flown');
  const [pick, setPick] = useState(PRESETS[3].id);
  const [style, setStyle] = useState('even');
  const [seed, setSeed] = useState(0);
  const [mode, setMode] = useState(hasRig ? 'replace' : 'replace');
  const saved = useSavedPresets();
  const [savedPick, setSavedPick] = useState(null); // a saved preset (team or mine), when the Saved tab is used
  const allSaved = [...saved.team, ...saved.mine];
  const sp = mount === 'saved' ? allSaved.find((r) => r.id === savedPick) || allSaved[0] || null : null;
  const preset = PRESETS.find((p) => p.id === pick);
  const rig = useMemo(() => (sp ? placeSaved(sp, { venue, library }) : buildRig(preset, { venue, stageH, library, style, seed })), [sp, preset, venue, stageH, library, style, seed]);
  const missing = sp ? rig.missing.map((m) => [m]) : preset.specs.filter(([lib]) => !library.some((l) => l.id === lib));
  const inList = mount === 'saved' ? [] : PRESETS.filter((p) => mountOf(p) === mount);
  const rooms = [...new Set(inList.map((p) => p.room))];
  const pickMount = (m) => { setMount(m); const first = PRESETS.find((p) => mountOf(p) === m); if (first && mountOf(preset) !== m) { setPick(first.id); setSeed(0); } };
  const sum = rig.summary;
  function shuffle() { setStyle(STYLES[Math.floor(Math.random() * STYLES.length)][0]); setSeed((n) => n + 1 + Math.floor(Math.random() * 5)); }
  return (
    <Backdrop onMouseDown={onClose}>
      <div className="dialog wide presets" role="dialog" aria-label="Light presets" onMouseDown={(e) => e.stopPropagation()}>
        <h2>Light presets</h2>
        <div className="seg settings-seg preset-mounts" role="tablist" aria-label="Where the lights go">
          {MOUNTS.map(([id, label]) => <button key={id} role="tab" aria-selected={mount === id} className={mount === id ? 'on' : ''} onClick={() => pickMount(id)}>{label} <span className="muted">({PRESETS.filter((p) => mountOf(p) === id).length})</span></button>)}
          <button role="tab" aria-selected={mount === 'saved'} className={mount === 'saved' ? 'on' : ''} onClick={() => setMount('saved')}>Team & my presets <span className="muted">({allSaved.length})</span></button>
        </div>
        <p className="muted small">{mount === 'saved' ? (saved.teamOn ? 'Presets your team saved (everyone who can open OnePlot sees them) and ones saved on this device. Save one from LX → Save as preset.' : 'Presets saved on this device. Save one from LX → Save as preset. (The team list appears when OnePlot is opened from Claude.)') : mount === 'flown' ? 'Lights hung on truss above the stage and room.' : mount === 'vertical' ? 'Truss towers, totems, ladders and booms standing on the floor — nothing hung from the ceiling.' : 'Lights on the floor and stage only — for venues that do not allow rigging.'}</p>
        <div className="presets-body">
          <div className="presets-list">
            {mount === 'saved' && (
              <>
                {saved.loading && <p className="muted small">Loading the team list…</p>}
                {saved.error && <p className="error small">{saved.error}</p>}
                {!saved.loading && allSaved.length === 0 && <p className="muted small">No saved presets yet. Build a rig in LX (or start from one of the presets), adjust it, then press <b>Save as preset</b>.</p>}
                {[['Team presets', saved.team], ['On this device', saved.mine]].filter(([, l]) => l.length).map(([title, list]) => (
                  <section key={title}>
                    <h4>{title}</h4>
                    {list.map((r) => (
                      <button key={r.id} className={'preset-card' + (sp && sp.id === r.id ? ' on' : '')} onClick={() => setSavedPick(r.id)}>
                        <b>{r.name}</b>
                        <span className="muted small">{savedCount(r)} lights · {(MOUNTS.find((m) => m[0] === r.mount) || ['', 'Rig'])[1]} · by {saved.authorOf(r)}{r.note ? ` · ${r.note}` : ''}</span>
                      </button>
                    ))}
                  </section>
                ))}
              </>
            )}
            {rooms.map((room) => (
              <section key={room}>
                <h4>{room}</h4>
                {inList.filter((p) => p.room === room).map((p) => (
                  <button key={p.id} className={'preset-card' + (p.id === pick ? ' on' : '')} onClick={() => { setPick(p.id); setSeed(0); }}>
                    <b>{p.name}</b>
                    <span className="muted small">{p.specs.reduce((a, s) => a + s[1], 0)} lights · {p.note}</span>
                  </button>
                ))}
              </section>
            ))}
          </div>
          <div className="presets-side">
            <h3>{sp ? sp.name : mount === 'saved' ? 'Team & my presets' : preset.name}</h3>
            {sp && <p className="muted small">Saved by {saved.authorOf(sp)}{sp.created ? ` on ${sp.created.slice(0, 10)}` : ''}. Built for a {sp.stage ? `${sp.stage.w} × ${sp.stage.d} m` : ''} stage; it is fitted to yours.</p>}
            {!sp && mount !== 'saved' && (
              <>
                <div className="seg settings-seg" role="group" aria-label="Layout style">
                  {STYLES.map(([id, label]) => <button key={id} className={style === id ? 'on' : ''} onClick={() => setStyle(id)}>{label}</button>)}
                </div>
                <button className="btn small" onClick={shuffle}>🎲 Shuffle (another style, colours and movement)</button>
              </>
            )}
            {(sp || mount !== 'saved') && <table className="preset-sum">
              <tbody>
                {sum.lights.map((l) => <tr key={l.name}><td>{l.qty} ×</td><td>{l.name}</td><td className="muted">{l.ch} ch</td></tr>)}
                <tr><td colSpan="3"><hr /></td></tr>
                <tr><td>{sum.total}</td><td>lights in total</td><td /></tr>
                <tr><td>{sum.trusses.length}</td><td>{sum.trusses.map((t) => `${t.name}${t.kind === 'tower' ? ` (${t.trim} m tower)` : t.kind === 'circle' ? ` (⌀ ${t.len} m)` : ` (${t.len} m)`}`).join(', ')}</td><td className="muted">{sum.trussMetres} m</td></tr>
                <tr><td>{sum.universes}</td><td>DMX universe{sum.universes > 1 ? 's' : ''} ({sum.ch} channels)</td><td /></tr>
                <tr><td colSpan="3" className="muted small">{sum.missingWeight ? 'Weight / power: fill them in the fixture library to see totals.' : `Weight ${sum.kg} kg · power ${sum.kw} kW`}</td></tr>
              </tbody>
            </table>}
            {missing.length > 0 && <p className="error small">Missing from your fixture library: {missing.map((m) => m[0]).join(', ')}{sp ? ' (those lights are left out)' : ''}</p>}
            {sp && saved.canDelete(sp) && <button className="linkbtn danger" onClick={async () => { if (await askConfirm(`Delete the preset “${sp.name}”${sp.team ? ' for the whole team' : ''}?`, 'Delete')) { await saved.remove(sp); setSavedPick(null); } }}>Delete this preset</button>}
            {hasRig && (sp || mount !== 'saved') && (
              <div className="seg settings-seg" role="group" aria-label="Replace or add">
                <button className={mode === 'replace' ? 'on' : ''} onClick={() => setMode('replace')}>Replace current rig</button>
                <button className={mode === 'add' ? 'on' : ''} onClick={() => setMode('add')}>Add to it</button>
              </div>
            )}
            {!sp && <p className="muted small">Trusses are sized to your stage. Lights are hung, spread evenly and patched. SHOW LIGHT turns on with the preset's colours and movement, so you can play it for the client.</p>}
          </div>
        </div>
        <div className="dialog-actions">
          <button className="btn" onClick={onClose}>Cancel</button>
          {sp
            ? <button className="btn primary" disabled={!rig.groups.length} onClick={() => onApply({ saved: sp }, { mode })}>Apply</button>
            : <button className="btn primary" disabled={mount === 'saved' || missing.length > 0} onClick={() => onApply(preset, { style, seed, mode })}>Apply</button>}
        </div>
      </div>
    </Backdrop>
  );
}
