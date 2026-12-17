// LX → Light presets: pick a rig, choose a style (or Shuffle), check what it needs, then Apply.
import { useEffect, useMemo, useState } from 'react';
import { PRESETS, STYLES, MOUNTS, mountOf, buildRig } from '../model/presets.js';

export default function PresetsDialog({ venue, stageH = 1, library, hasRig, onApply, onClose }) {
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const [mount, setMount] = useState('flown');
  const [pick, setPick] = useState(PRESETS[3].id);
  const [style, setStyle] = useState('even');
  const [seed, setSeed] = useState(0);
  const [mode, setMode] = useState(hasRig ? 'replace' : 'replace');
  const preset = PRESETS.find((p) => p.id === pick);
  const rig = useMemo(() => buildRig(preset, { venue, stageH, library, style, seed }), [preset, venue, stageH, library, style, seed]);
  const missing = preset.specs.filter(([lib]) => !library.some((l) => l.id === lib));
  const inList = PRESETS.filter((p) => mountOf(p) === mount);
  const rooms = [...new Set(inList.map((p) => p.room))];
  const pickMount = (m) => { setMount(m); const first = PRESETS.find((p) => mountOf(p) === m); if (first && mountOf(preset) !== m) { setPick(first.id); setSeed(0); } };
  const sum = rig.summary;
  function shuffle() { setStyle(STYLES[Math.floor(Math.random() * STYLES.length)][0]); setSeed((n) => n + 1 + Math.floor(Math.random() * 5)); }
  return (
    <div className="backdrop" onMouseDown={onClose}>
      <div className="dialog wide presets" role="dialog" aria-label="Light presets" onMouseDown={(e) => e.stopPropagation()}>
        <h2>Light presets</h2>
        <div className="seg settings-seg preset-mounts" role="tablist" aria-label="Where the lights go">
          {MOUNTS.map(([id, label]) => <button key={id} role="tab" aria-selected={mount === id} className={mount === id ? 'on' : ''} onClick={() => pickMount(id)}>{label} <span className="muted">({PRESETS.filter((p) => mountOf(p) === id).length})</span></button>)}
        </div>
        <p className="muted small">{mount === 'flown' ? 'Lights hung on truss above the stage and room.' : mount === 'vertical' ? 'Truss towers, totems, ladders and booms standing on the floor — nothing hung from the ceiling.' : 'Lights on the floor and stage only — for venues that do not allow rigging.'}</p>
        <div className="presets-body">
          <div className="presets-list">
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
            <h3>{preset.name}</h3>
            <div className="seg settings-seg" role="group" aria-label="Layout style">
              {STYLES.map(([id, label]) => <button key={id} className={style === id ? 'on' : ''} onClick={() => setStyle(id)}>{label}</button>)}
            </div>
            <button className="btn small" onClick={shuffle}>🎲 Shuffle (another style, colours and movement)</button>
            <table className="preset-sum">
              <tbody>
                {sum.lights.map((l) => <tr key={l.name}><td>{l.qty} ×</td><td>{l.name}</td><td className="muted">{l.ch} ch</td></tr>)}
                <tr><td colSpan="3"><hr /></td></tr>
                <tr><td>{sum.total}</td><td>lights in total</td><td /></tr>
                <tr><td>{sum.trusses.length}</td><td>{sum.trusses.map((t) => `${t.name}${t.kind === 'tower' ? ` (${t.trim} m tower)` : t.kind === 'circle' ? ` (⌀ ${t.len} m)` : ` (${t.len} m)`}`).join(', ')}</td><td className="muted">{sum.trussMetres} m</td></tr>
                <tr><td>{sum.universes}</td><td>DMX universe{sum.universes > 1 ? 's' : ''} ({sum.ch} channels)</td><td /></tr>
                <tr><td colSpan="3" className="muted small">{sum.missingWeight ? 'Weight / power: fill them in the fixture library to see totals.' : `Weight ${sum.kg} kg · power ${sum.kw} kW`}</td></tr>
              </tbody>
            </table>
            {missing.length > 0 && <p className="error small">Missing from your fixture library: {missing.map((m) => m[0]).join(', ')}</p>}
            {hasRig && (
              <div className="seg settings-seg" role="group" aria-label="Replace or add">
                <button className={mode === 'replace' ? 'on' : ''} onClick={() => setMode('replace')}>Replace current rig</button>
                <button className={mode === 'add' ? 'on' : ''} onClick={() => setMode('add')}>Add to it</button>
              </div>
            )}
            <p className="muted small">Trusses are sized to your stage. Lights are hung, spread evenly and patched. SHOW LIGHT turns on with the preset's colours and movement, so you can play it for the client.</p>
          </div>
        </div>
        <div className="dialog-actions">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={missing.length > 0} onClick={() => onApply(preset, { style, seed, mode })}>Apply</button>
        </div>
      </div>
    </div>
  );
}
