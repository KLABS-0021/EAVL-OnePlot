// Left panel → Sound tab: add speakers and other sound gear, see counts, delays and wireless.
import { Fragment } from 'react';
import { SOUND_KINDS, MIC_TYPES } from '../model/sound.js';
import { SpeakerIcon, KindIcon } from './SoundIcon.jsx';

export default function SoundPanel({ project, library, delays, placing, setPlacing, openLibrary, onSelect, cableDraft, startCable }) {
  const items = project.sound.items;
  const speakers = items.filter((i) => i.kind === 'speaker');
  const byLib = {};
  speakers.forEach((s) => { byLib[s.libId] = (byLib[s.libId] || 0) + 1; });
  const mics = items.filter((i) => i.kind === 'mic');
  const micCount = {};
  mics.forEach((m) => { micCount[m.micType || 'Wired'] = (micCount[m.micType || 'Wired'] || 0) + 1; });
  const others = SOUND_KINDS.filter((k) => k.id !== 'mic').map((k) => ({ ...k, n: items.filter((i) => i.kind === k.id).length })).filter((k) => k.n);
  const delayItems = speakers.filter((s) => delays[s.id] !== undefined);
  const weight = speakers.reduce((t, s) => t + (Number(library.find((l) => l.id === s.libId)?.weight) || 0), 0);
  const power = speakers.reduce((t, s) => t + (Number(library.find((l) => l.id === s.libId)?.power) || 0), 0)
    + items.filter((i) => i.kind === 'amp').reduce((t, a) => t + (Number(a.power) || 0), 0);
  const placingLabel = placing?.type === 'sound' ? (placing.kind === 'speaker' ? library.find((l) => l.id === placing.libId)?.model : SOUND_KINDS.find((k) => k.id === placing.kind)?.label) : null;

  return (
    <div className="panel-body">
      <button className="btn" onClick={openLibrary}>Speaker library</button>

      <label className="field">Add speaker
        <select value="" onChange={(e) => e.target.value && setPlacing({ type: 'sound', kind: 'speaker', libId: e.target.value })}>
          <option value="">{library.length ? 'Choose speaker…' : 'Library is empty: open Speaker library'}</option>
          {library.map((l) => <option key={l.id} value={l.id}>{l.brand} {l.model} ({l.type})</option>)}
        </select>
      </label>
      <label className="field">Add other sound gear
        <select value="" onChange={(e) => e.target.value && setPlacing({ type: 'sound', kind: e.target.value })}>
          <option value="">Choose…</option>
          {SOUND_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
        </select>
      </label>
      {placingLabel && <span className="hint">Tap the plan to place: {placingLabel}. <button className="linkbtn" onClick={() => setPlacing(null)}>Done</button></span>}
      <button className="btn" onClick={startCable} disabled={!!cableDraft}>{cableDraft ? 'Drawing cable…' : 'Draw cable run'}</button>

      <div className="section-title">SPEAKERS ({speakers.length})</div>
      {speakers.length === 0 && <p className="muted small">None yet.</p>}
      {Object.entries(byLib).map(([libId, n]) => {
        const l = library.find((x) => x.id === libId);
        return (
          <button key={libId} className="row-btn" onClick={() => onSelect({ kind: 'sitem', id: speakers.find((s) => s.libId === libId).id })}>
            <SpeakerIcon type={l?.type} size={20} /><span className="grow">{l ? `${l.model}` : 'Missing model'}<span className="muted small"> · {l?.type}</span></span><b>×{n}</b>
          </button>
        );
      })}
      {(weight > 0 || power > 0) && <p className="muted small">Speakers + amps: {Math.round(weight)} kg · {(power / 1000).toFixed(1)} kW</p>}

      {delayItems.length > 0 && (
        <>
          <div className="section-title">DELAY TIMES</div>
          {delayItems.map((s) => (
            <button key={s.id} className="row-btn" onClick={() => onSelect({ kind: 'sitem', id: s.id })}>
              <span className="grow">{s.name || 'Delay'}</span>
              <b className="mono">{delays[s.id] ? `${delays[s.id].ms} ms` : 'no main PA'}</b>
            </button>
          ))}
        </>
      )}

      <div className="section-title">MICS ({mics.length})</div>
      {mics.length === 0 ? <p className="muted small">None yet.</p> : (
        <dl className="summary">{MIC_TYPES.filter((t) => micCount[t]).map((t) => <Fragment key={t}><dt>{t}</dt><dd>{micCount[t]}</dd></Fragment>)}</dl>
      )}
      {others.length > 0 && (
        <>
          <div className="section-title">CONTROL & RACKS</div>
          {others.map((k) => (
            <button key={k.id} className="row-btn" onClick={() => onSelect({ kind: 'sitem', id: items.find((i) => i.kind === k.id).id })}>
              <KindIcon kind={k.id} size={20} /><span className="grow">{k.label}</span><b>×{k.n}</b>
            </button>
          ))}
        </>
      )}
      <div className="section-title">CABLES ({project.sound.cables.length})</div>
      {project.sound.cables.map((c) => <button key={c.id} className="row-btn" onClick={() => onSelect({ kind: 'cable', id: c.id })}><span className="grow">{c.name}</span><b className="mono">{c.len} m</b></button>)}
    </div>
  );
}
