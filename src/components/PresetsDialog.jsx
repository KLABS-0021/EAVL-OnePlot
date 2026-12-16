// LX → Rig presets: pick a rig, choose a style (or Shuffle), check what it needs, then Apply.
import { useMemo, useState } from 'react';
import { PRESETS, STYLES, buildRig } from '../model/presets.js';

export default function PresetsDialog({ venue, library, hasRig, onApply, onClose }) {
  const [pick, setPick] = useState(PRESETS[3].id);
  const [style, setStyle] = useState('even');
  const [seed, setSeed] = useState(0);
  const [mode, setMode] = useState(hasRig ? 'replace' : 'replace');
  const preset = PRESETS.find((p) => p.id === pick);
  const rig = useMemo(() => buildRig(preset, { venue, library, style, seed }), [preset, venue, library, style, seed]);
  const missing = preset.specs.filter(([lib]) => !library.some((l) => l.id === lib));
  const rooms = [...new Set(PRESETS.map((p) => p.room))];
  const sum = rig.summary;
  function shuffle() { setStyle(STYLES[Math.floor(Math.random() * STYLES.length)][0]); setSeed((n) => n + 1 + Math.floor(Math.random() * 5)); }
  return (
    <div className="backdrop" onMouseDown={onClose}>
      <div className="dialog wide presets" role="dialog" aria-label="Rig presets" onMouseDown={(e) => e.stopPropagation()}>
        <h2>Rig presets</h2>
        <div className="presets-body">
          <div className="presets-list">
            {rooms.map((room) => (
              <section key={room}>
                <h4>{room}</h4>
                {PRESETS.filter((p) => p.room === room).map((p) => (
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
