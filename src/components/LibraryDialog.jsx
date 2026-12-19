// Equipment library (lighting fixtures or speakers): search, favourites, recently used, add/edit with a photo.
// kind 'lx' → DMX modes; kind 'sound' → coverage angles, max SPL and throw.
import { useState } from 'react';
import { FIXTURE_TYPES, TYPE_COLOR } from '../model/lx.js';
import { shrinkPhoto } from '../store/library.js';
import { newId } from '../model/project.js';
import { askConfirm } from './Dialog.jsx';
import { FixtureIcon } from './FixtureIcon.jsx';
import { SPEAKER_TYPES, SOUND_COLOR } from '../model/sound.js';
import { SpeakerIcon } from './SoundIcon.jsx';
import { LED_COLOR, panelPx } from '../model/led.js';
import { LedIcon } from './LedIcon.jsx';
import NumInput from './NumInput.jsx';
import { opticsOf } from '../model/showlight.js';
import Backdrop from './Backdrop.jsx';

const blank = (kind) => (kind === 'led'
  ? { id: null, brand: '', model: '', type: 'LED panel', desc: '', weight: '', power: '', size: '', photo: null, panelW: 1000, panelH: 500, pitch: 2.976 }
  : kind === 'sound'
  ? { id: null, brand: '', model: '', type: SPEAKER_TYPES[0], desc: '', weight: '', power: '', size: '', photo: null, coverageH: 90, coverageV: 10, maxSpl: 135, throw: 30 }
  : { id: null, brand: '', model: '', type: FIXTURE_TYPES[0], desc: '', weight: '', power: '', size: '', photo: null, modes: [{ name: 'Standard', ch: 16 }] });
const specLine = (kind, l) => (kind === 'led'
  ? `${l.panelW} × ${l.panelH} mm · P${l.pitch} · ${panelPx(l.panelW, l.pitch)} × ${panelPx(l.panelH, l.pitch)} px`
  : kind === 'sound'
  ? `${l.coverageH}° × ${l.coverageV}° · ${l.maxSpl} dB · ${l.throw} m`
  : l.modes.map((m) => `${m.name} ${m.ch}ch`).join(' · '));
const kb = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB');

export default function LibraryDialog({ kind = 'lx', library, update, onAddToShow, onClose }) {
  const isSound = kind === 'sound';
  const isLed = kind === 'led';
  const types = isLed ? ['LED panel'] : isSound ? SPEAKER_TYPES : FIXTURE_TYPES;
  const noun = isLed ? 'panel' : isSound ? 'speaker' : 'fixture';
  const Icon = ({ type, size }) => (isLed ? <LedIcon size={size} /> : isSound ? <SpeakerIcon type={type} size={size} /> : <FixtureIcon type={type} size={size} />);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [selId, setSelId] = useState(library[0]?.id || null);
  const [draft, setDraft] = useState(library.length ? null : blank(kind));
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  let list = library.filter((l) => !q || (l.brand + ' ' + l.model + ' ' + l.type).toLowerCase().includes(q.toLowerCase()));
  if (filter === 'fav') list = list.filter((l) => l.fav);
  if (filter === 'recent') list = list.filter((l) => l.lastUsed).sort((a, b) => b.lastUsed - a.lastUsed);
  const sel = library.find((l) => l.id === selId);

  const setD = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const setMode = (i, patch) => setD({ modes: draft.modes.map((m, j) => (j === i ? { ...m, ...patch } : m)) });

  async function pickPhoto(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const r = await shrinkPhoto(file);
      setD({ photo: r.url });
      setNote(r.after < r.before ? `Auto-shrunk ${kb(r.before)} → ${kb(r.after)}` : `Photo added (${kb(r.after)})`);
    } catch { setError('Could not read that image. Try a PNG, JPG or SVG.'); }
  }

  function save(e) {
    e.preventDefault();
    if (!draft.brand.trim() || !draft.model.trim()) return setError('Please fill in brand and model.');
    let clean;
    if (isLed) {
      const w = parseFloat(draft.panelW), h = parseFloat(draft.panelH), pt = parseFloat(draft.pitch);
      if (!(w > 0) || !(h > 0)) return setError('Please type the panel width and height in mm.');
      if (!(pt > 0)) return setError('Please type the pixel pitch in mm (e.g. 3.91).');
      clean = { ...draft, brand: draft.brand.trim(), model: draft.model.trim(), panelW: w, panelH: h, pitch: pt };
    } else if (isSound) {
      const h = parseFloat(draft.coverageH), v = parseFloat(draft.coverageV), spl = parseFloat(draft.maxSpl), th = parseFloat(draft.throw);
      if (!(h > 0 && h <= 360) || !(v > 0 && v <= 180)) return setError('Coverage angles must be between 1° and 360°.');
      if (!(spl > 0) || !(th > 0)) return setError('Please fill in max SPL and throw distance.');
      clean = { ...draft, brand: draft.brand.trim(), model: draft.model.trim(), coverageH: h, coverageV: v, maxSpl: spl, throw: th };
    } else {
      if (!draft.modes.length) return setError('Add at least one DMX mode.');
      for (const m of draft.modes) {
        const ch = parseInt(m.ch, 10);
        if (!String(m.name).trim() || !(ch >= 1 && ch <= 512)) return setError('Each DMX mode needs a name and 1–512 channels.');
      }
      clean = { ...draft, brand: draft.brand.trim(), model: draft.model.trim(), modes: draft.modes.map((m) => ({ name: String(m.name).trim(), ch: parseInt(m.ch, 10) })) };
    }
    if (clean.id) update((lib) => lib.map((l) => (l.id === clean.id ? { ...l, ...clean } : l)));
    else { clean.id = newId('fx'); clean.fav = false; clean.lastUsed = 0; update((lib) => [clean, ...lib]); }
    setSelId(clean.id); setDraft(null); setError(''); setNote('');
  }

  async function remove(l) {
    if (!(await askConfirm(`Delete ${l.brand} ${l.model} from the library? Shows that use it will lose it.`, 'Delete'))) return;
    update((lib) => lib.filter((x) => x.id !== l.id));
    setSelId(null);
  }

  return (
    <Backdrop onMouseDown={onClose}>
      <div className="dialog wide" role="dialog" aria-label={isLed ? 'LED panel library' : isSound ? 'Speaker library' : 'Fixture library'} onMouseDown={(e) => e.stopPropagation()}>
        <div className="dlg-head">
          <h2>{isLed ? 'LED panel library' : isSound ? 'Speaker library' : 'Fixture library'}</h2>
          <span className="muted">Saved for every show · {library.length} {noun}s</span>
          <div className="grow" />
          <button className="btn" onClick={onClose}>Close</button>
        </div>
        <div className="lib">
          <div className="lib-list">
            <div className="pair">
              <input placeholder="Search brand or model" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search fixtures" />
              <button className="btn primary" onClick={() => { setDraft(blank(kind)); setError(''); setNote(''); }}>+ Add {noun}</button>
            </div>
            <div className="chips">
              {[['all', 'All'], ['fav', '★ Favourites'], ['recent', 'Recently used']].map(([k, label]) => (
                <button key={k} className={'chip' + (filter === k ? ' on' : '')} onClick={() => setFilter(k)}>{label}</button>
              ))}
            </div>
            <div className="lib-items">
              {list.length === 0 && <div className="empty">{library.length ? 'Nothing matches.' : `Your library is empty. Click + Add ${noun}.`}</div>}
              {list.map((l) => (
                <div key={l.id} className={'lib-item' + (l.id === selId && !draft ? ' on' : '')}>
                  <button className="lib-open" onClick={() => { setSelId(l.id); setDraft(null); }}>
                    <span className="thumb">{l.photo ? <img src={l.photo} alt="" /> : <Icon type={l.type} size={26} />}</span>
                    <span className="lib-text"><b>{l.brand} {l.model}</b><span>{l.type}</span><span className="muted">{specLine(kind, l)}</span></span>
                  </button>
                  <button className="star" aria-label={l.fav ? 'Remove favourite' : 'Add favourite'} style={{ color: l.fav ? '#F5A524' : '#C3CAD4' }} onClick={() => update((lib) => lib.map((x) => (x.id === l.id ? { ...x, fav: !x.fav } : x)))}>★</button>
                </div>
              ))}
            </div>
          </div>

          <div className="lib-detail">
            {draft ? (
              <form onSubmit={save} className="lib-form">
                <h3>{draft.id ? 'Edit' : 'Add'} {noun}</h3>
                <div className="row3">
                  <label className="field">Brand<input value={draft.brand} onChange={(e) => setD({ brand: e.target.value })} placeholder="e.g. Generic" /></label>
                  <label className="field">Model<input value={draft.model} onChange={(e) => setD({ model: e.target.value })} placeholder="e.g. Beam 7R" /></label>
                  <label className="field">Type
                    <select value={draft.type} onChange={(e) => setD({ type: e.target.value })}>{types.map((t) => <option key={t}>{t}</option>)}</select>
                  </label>
                </div>
                <label className="field">Description<textarea rows={2} value={draft.desc} onChange={(e) => setD({ desc: e.target.value })} /></label>
                <div className="photo-row">
                  <div className="field">
                    <span>Photo</span>
                    <div className="photo-box">{draft.photo ? <img src={draft.photo} alt="Fixture" /> : <span className="muted">No photo</span>}</div>
                    <label className="btn upload">Upload photo<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={pickPhoto} /></label>
                    {draft.photo && <button type="button" className="linkbtn" onClick={() => setD({ photo: null })}>Remove photo</button>}
                    {note && <span className="ok small">{note}</span>}
                  </div>
                  <div className="grow col">
                    <div className="row3">
                      <label className="field">Weight (kg)<NumInput min="0" step="0.1" value={draft.weight} onChange={(e) => setD({ weight: e.target.value })} /></label>
                      <label className="field">Power (W)<NumInput min="0" value={draft.power} onChange={(e) => setD({ power: e.target.value })} /></label>
                      <label className="field">Size (optional)<input value={draft.size} onChange={(e) => setD({ size: e.target.value })} placeholder="40 × 30 × 60 cm" /></label>
                    </div>
                    {isLed ? (
                      <div className="row3">
                        <label className="field">Panel width (mm)<NumInput min="1" value={draft.panelW} onChange={(e) => setD({ panelW: e.target.value })} /></label>
                        <label className="field">Panel height (mm)<NumInput min="1" value={draft.panelH} onChange={(e) => setD({ panelH: e.target.value })} /></label>
                        <label className="field">Pixel pitch (mm)<NumInput min="0.1" step="0.01" value={draft.pitch} onChange={(e) => setD({ pitch: e.target.value })} /></label>
                        <span className="muted small">= {panelPx(draft.panelW || 1, draft.pitch || 1)} × {panelPx(draft.panelH || 1, draft.pitch || 1)} px per panel. Weight and power are per panel.</span>
                      </div>
                    ) : isSound ? (
                      <div className="row3">
                        <label className="field">Coverage H (°)<NumInput min="1" max="360" value={draft.coverageH} onChange={(e) => setD({ coverageH: e.target.value })} /></label>
                        <label className="field">Coverage V (°)<NumInput min="1" max="180" value={draft.coverageV} onChange={(e) => setD({ coverageV: e.target.value })} /></label>
                        <label className="field">Max SPL (dB)<NumInput min="1" value={draft.maxSpl} onChange={(e) => setD({ maxSpl: e.target.value })} /></label>
                        <label className="field">Throw (m)<NumInput min="1" value={draft.throw} onChange={(e) => setD({ throw: e.target.value })} /></label>
                      </div>
                    ) : (
                    <div className="field">
                        <span>DMX modes</span>
                        {draft.modes.map((m, i) => (
                          <div key={i} className="mode-row">
                            <input aria-label="Mode name" value={m.name} placeholder="Mode name" onChange={(e) => setMode(i, { name: e.target.value })} />
                            <NumInput aria-label="Channels" min="1" max="512" value={m.ch} onChange={(e) => setMode(i, { ch: e.target.value })} />
                            <span className="muted">ch</span>
                            <button type="button" className="btn small danger" aria-label="Remove mode" onClick={() => setD({ modes: draft.modes.filter((_, j) => j !== i) })}>×</button>
                          </div>
                        ))}
                        <button type="button" className="btn small" onClick={() => setD({ modes: [...draft.modes, { name: '', ch: '' }] })}>+ Add mode</button>
                      </div>
                    )}
                    {kind === 'lx' && <OpticsFields draft={draft} setD={setD} />}
                  </div>
                </div>
                {error && <p className="error">{error}</p>}
                <div className="pair">
                  <button type="submit" className="btn primary">Save to library</button>
                  {library.length > 0 && <button type="button" className="btn" onClick={() => { setDraft(null); setError(''); }}>Cancel</button>}
                </div>
              </form>
            ) : sel ? (
              <div className="col">
                <div className="det-top">
                  <div className="photo-box big">{sel.photo ? <img src={sel.photo} alt="Photo" /> : <Icon type={sel.type} size={64} />}</div>
                  <div className="col">
                    <span className="muted">{sel.brand}</span>
                    <h3 className="det-title">{sel.model}</h3>
                    <span className="tag" style={{ borderColor: isLed ? LED_COLOR : isSound ? SOUND_COLOR : TYPE_COLOR[sel.type] }}>{sel.type}</span>
                    {sel.desc && <p>{sel.desc}</p>}
                    <span className="muted">Weight {sel.weight || '—'} kg · Power {sel.power || '—'} W{sel.size ? ' · ' + sel.size : ''}</span>
                  </div>
                </div>
                {isLed ? (
                  <dl className="summary">
                    <dt>Panel size</dt><dd>{sel.panelW} × {sel.panelH} mm</dd>
                    <dt>Pixel pitch</dt><dd>{sel.pitch} mm</dd>
                    <dt>Pixels per panel</dt><dd>{panelPx(sel.panelW, sel.pitch)} × {panelPx(sel.panelH, sel.pitch)}</dd>
                  </dl>
                ) : isSound ? (
                  <dl className="summary">
                    <dt>Coverage</dt><dd>{sel.coverageH}° H × {sel.coverageV}° V</dd>
                    <dt>Max SPL</dt><dd>{sel.maxSpl} dB</dd>
                    <dt>Throw</dt><dd>{sel.throw} m</dd>
                  </dl>
                ) : (
                  <table className="tbl">
                    <thead><tr><th>DMX mode</th><th>Channels</th></tr></thead>
                    <tbody>{sel.modes.map((m, i) => <tr key={i}><td>{m.name}</td><td className="mono">{m.ch}</td></tr>)}</tbody>
                  </table>
                )}
                <div className="pair">
                  {onAddToShow && <button className="btn primary" onClick={() => onAddToShow(sel)}>+ Add to show</button>}
                  <button className="btn" onClick={() => { setDraft({ ...sel, ...(sel.modes ? { modes: sel.modes.map((m) => ({ ...m })) } : {}) }); setNote(''); setError(''); }}>Edit</button>
                  <button className="btn danger" onClick={() => remove(sel)}>Delete</button>
                </div>
              </div>
            ) : (
              <div className="empty">Pick a fixture on the left, or click + Add fixture.</div>
            )}
          </div>
        </div>
      </div>
    </Backdrop>
  );
}

// Optics used by SHOW LIGHT (blank = typical values for the fixture type).
function OpticsFields({ draft, setD }) {
  const o = { ...opticsOf({ type: draft.type }), ...(draft.optics || {}) };
  const set = (patch) => setD({ optics: { ...(draft.optics || {}), ...patch } });
  const prismKey = (o.prisms || []).join('+') || 'none';
  return (
    <div className="field optics-box">
      <span>SHOW LIGHT optics</span>
      <div className="row2">
        <label className="field">Beam style
          <select aria-label="Beam style" value={o.style} onChange={(e) => set({ style: e.target.value })}>
            <option value="single">Normal head</option>
            <option value="cells">Bar with cells (tilt only)</option>
            <option value="strip">Frosted batten (strip)</option>
            <option value="beeye">Bee eye (19 lenses)</option>
          </select>
        </label>
        <label className="field">Prism
          <select aria-label="Prism" value={prismKey} onChange={(e) => set({ prisms: e.target.value === 'none' ? [] : e.target.value.split('+').map(Number) })}>
            <option value="none">None</option><option value="3">3-facet</option><option value="8">8-facet</option><option value="3+8">3 + 8-facet</option>
          </select>
        </label>
        <label className="field">Zoom min (°)<NumInput aria-label="Zoom min" min="0.5" max="180" step="0.5" value={o.zoom[0]} onChange={(e) => set({ zoom: [Number(e.target.value), o.zoom[1]] })} /></label>
        <label className="field">Zoom max (°)<NumInput aria-label="Zoom max" min="0.5" max="180" step="0.5" value={o.zoom[1]} onChange={(e) => set({ zoom: [o.zoom[0], Number(e.target.value)] })} /></label>
        {(o.style === 'cells' || o.style === 'strip') && <label className="field">Bar length (m)<NumInput aria-label="Bar length" min="0.2" max="4" step="0.1" value={o.length || 1} onChange={(e) => set({ length: Number(e.target.value) })} /></label>}
        {o.style === 'cells' && <label className="field">Cells<NumInput aria-label="Cells" min="1" max="64" value={o.cells || 12} onChange={(e) => set({ cells: Number(e.target.value) })} /></label>}
      </div>
      <label className="check"><input type="checkbox" checked={!!o.modes} onChange={(e) => set({ modes: e.target.checked })} /> Hybrid: Beam / Spot / Wash modes</label>
    </div>
  );
}
