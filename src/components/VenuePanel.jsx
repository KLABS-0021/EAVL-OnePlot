// Left panel → Venue tab: room, trace from plan, stage, seating and items.
import { useRef, useState } from 'react';
import { STAGE_PRESETS, SEATING, ROOM_SHAPES, STAGE_SHAPES } from '../model/project.js';
import { ITEM_TYPES, ITEM_GROUPS, itemType } from '../model/items.js';
import { layoutFor } from '../model/seating.js';
import { wallLengths } from '../model/trace.js';
import { useSettings, setSettings, toFt, fromFt, mFt } from '../store/settings.js';
import NumInput from './NumInput.jsx';
import Range from './Range.jsx';

const num = (v, min, max) => { const n = parseFloat(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null; };

const SUBS = [['room', 'Room'], ['stage', 'Stage'], ['audience', 'Audience'], ['doors', 'Doors'], ['foh', 'FOH'], ['more', 'More']];
const SUB_GROUPS = { room: ['building'], stage: ['stage'], audience: ['tables', 'people'], foh: ['foh', 'fnb', 'gear'], more: ['backstage', 'building', 'stage', 'foh', 'fnb', 'tables', 'people', 'gear'] };

export default function VenuePanel({ project, change, seating, placing, setPlacing, onSelect, tablesApi, traceApi, onLook }) {
  const v = project.venue;
  const [sub, setSub] = useState('room');
  const app = useSettings();
  const ft = app.stageUnits === 'ft';
  const setVenue = (patch) => change((p) => ({ ...p, venue: { ...p.venue, ...patch } }));
  const setNum = (key, min, max) => (e) => { const n = num(e.target.value, min, max); if (n !== null) setVenue({ [key]: n }); };
  const stageH = Number((project.view3d && project.view3d.stageH) ?? 1);

  function setStagePreset(id) {
    const pr = STAGE_PRESETS.find((s) => s.id === id);
    if (id === 'custom') setVenue({ stage: { ...v.stage, preset: 'custom', w: v.stage.w || 10, d: v.stage.d || 5 } });
    else setVenue({ stage: { ...v.stage, preset: id, w: pr.w, d: pr.d } });
  }
  // stage sizes are typed in metres or feet (Settings), always stored in metres
  const shown = (m) => (ft ? toFt(m) : m);
  const setStage = (key, min, max) => (e) => { let n = parseFloat(e.target.value); if (!Number.isFinite(n)) return; if (ft) n = fromFt(n); n = Math.min(max, Math.max(min, n)); setVenue({ stage: { ...v.stage, preset: 'custom', [key]: Math.round(n * 100) / 100 } }); };
  const setStageHeight = (e) => { let n = parseFloat(e.target.value); if (!Number.isFinite(n)) return; if (ft) n = fromFt(n); change((p) => ({ ...p, view3d: { ...(p.view3d || {}), stageH: Math.round(Math.min(4, Math.max(0, n)) * 100) / 100 } })); };

  const counts = {};
  project.items.forEach((it) => { counts[it.type] = (counts[it.type] || 0) + 1; });
  const lay = layoutFor(v);
  const setSeatOpt = (key) => (e) => { const n = parseFloat(e.target.value); if (!Number.isFinite(n) || n < 0) return; change((p) => ({ ...p, venue: { ...p.venue, seatOpts: { ...(p.venue.seatOpts || {}), [p.venue.seating]: { ...((p.venue.seatOpts || {})[p.venue.seating] || {}), [key]: n } } } })); };
  const resetSeatOpts = () => change((p) => { const o = { ...(p.venue.seatOpts || {}) }; delete o[p.venue.seating]; return { ...p, venue: { ...p.venue, seatOpts: o } }; });
  const u = v.underlay;

  return (
    <div className="panel-body venue-panel">
      <div className="seg venue-subs" role="tablist" aria-label="Venue parts">
        {SUBS.map(([id, label]) => <button key={id} role="tab" aria-selected={sub === id} className={sub === id ? 'on' : ''} onClick={() => setSub(id)}>{label}</button>)}
      </div>
      {sub === 'room' && <>
      <div className="section-title">ROOM</div>
      <label className="field">Room shape
        <select value={v.shape} onChange={(e) => setVenue({ shape: e.target.value })}>
          {ROOM_SHAPES.map(([id, label]) => <option key={id} value={id} disabled={id === 'custom' && !(v.points && v.points.length >= 3)}>{label}</option>)}
        </select>
      </label>
      {v.shape !== 'custom' && (
        <div className="field">
          <span>Room size W × D (m)</span>
          <div className="pair">
            <NumInput aria-label="Room width in metres" min="4" max="300" step="0.5" value={v.width} onChange={setNum('width', 4, 300)} />
            <span>×</span>
            <NumInput aria-label="Room length in metres" min="4" max="300" step="0.5" value={v.length} onChange={setNum('length', 4, 300)} />
          </div>
        </div>
      )}
      {['L', 'T', 'U'].includes(v.shape) && (
        <div className="field">
          <span>{v.shape === 'L' ? 'Corner cut-out, back right' : v.shape === 'T' ? 'Cut-out each back corner' : 'Notch in the back wall'} W × D (m)</span>
          <div className="pair">
            <NumInput aria-label="Cut-out width" min="1" step="0.5" value={v.cutWidth ?? 8} onChange={setNum('cutWidth', 1, v.width - 1)} />
            <span>×</span>
            <NumInput aria-label="Cut-out length" min="1" step="0.5" value={v.cutLength ?? 6} onChange={setNum('cutLength', 1, v.length - 1)} />
          </div>
        </div>
      )}
      {v.shape === 'custom' && <p className="muted small">Traced room · {v.width} × {v.length} m overall · walls {wallLengths(v.points || []).join(' · ')} m</p>}
      <div className="field">
        <span>Ceiling height / lowest point (m)</span>
        <div className="pair">
          <NumInput aria-label="Ceiling height" min="2" step="0.1" value={(project.view3d && project.view3d.wallH) ?? 6} onChange={(e) => { const n = num(e.target.value, 2, 40); if (n !== null) change((p) => ({ ...p, view3d: { ...(p.view3d || {}), wallH: n } })); }} />
          <span>/</span>
          <NumInput aria-label="Lowest point" min="0" step="0.1" placeholder="none" value={v.lowPoint ?? ''} onChange={(e) => { const t = String(e.target.value).trim(); setVenue({ lowPoint: t === '' ? '' : num(t, 0, 40) ?? '' }); }} />
        </div>
        <span className="muted small">Lowest point = chandeliers, beams or ducts. Trusses above it get a warning.</span>
      </div>

      <TraceBox u={u} traceApi={traceApi} venue={v} />
      </>}

      {sub === 'stage' && <>
      <div className="section-title">STAGE</div>
      <div className="pair">
        <label className="field grow">Shape
          <select value={v.stage.shape || 'rect'} onChange={(e) => setVenue({ stage: { ...v.stage, shape: e.target.value, w: v.stage.w || 12, d: v.stage.d || 6 } })} disabled={!v.stage.w}>
            {STAGE_SHAPES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="field grow">Size
          <select value={v.stage.preset} onChange={(e) => setStagePreset(e.target.value)}>
            {STAGE_PRESETS.map((s) => <option key={s.id} value={s.id}>{s.w ? `${s.w} × ${s.d} m (${toFt(s.w)} × ${toFt(s.d)} ft)` : s.label}</option>)}
          </select>
        </label>
      </div>
      {!!v.stage.w && (
        <>
          <div className="field">
            <span className="units-row">{v.stage.shape === 'round' ? 'Diameter × height' : 'W × D × H'}
              <span className="seg mini" role="group" aria-label="Stage units">
                <button className={!ft ? 'on' : ''} onClick={() => setSettings({ stageUnits: 'm' })}>m</button>
                <button className={ft ? 'on' : ''} onClick={() => setSettings({ stageUnits: 'ft' })}>ft</button>
              </span>
            </span>
            <div className="pair">
              <NumInput aria-label="Stage width" min="1" step={ft ? 1 : 0.5} value={shown(v.stage.w)} onChange={setStage('w', 1, v.width)} />
              {v.stage.shape !== 'round' && <><span>×</span><NumInput aria-label="Stage depth" min="1" step={ft ? 1 : 0.5} value={shown(v.stage.d)} onChange={setStage('d', 1, v.length - 1)} /></>}
              <span>×</span>
              <NumInput aria-label="Stage height" min="0" step={ft ? 0.5 : 0.1} presets={ft ? [1, 2, 3, 4] : [0.4, 0.6, 0.8, 1, 1.2]} value={shown(stageH)} onChange={setStageHeight} />
            </div>
            <span className="muted small">{v.stage.shape === 'round' ? `⌀ ${mFt(v.stage.w)}` : `${mFt(v.stage.w)} × ${mFt(v.stage.d)}`} · H {mFt(stageH)}</span>
          </div>
          {v.stage.shape === 'T' && (
            <div className="field">
              <span>Runway W × D ({ft ? 'ft' : 'm'})</span>
              <div className="pair">
                <NumInput aria-label="Runway width" min="0.5" step={ft ? 1 : 0.5} value={shown(v.stage.runW ?? 2)} onChange={setStage('runW', 0.5, 10)} />
                <span>×</span>
                <NumInput aria-label="Runway length" min="1" step={ft ? 1 : 0.5} value={shown(v.stage.runD ?? 6)} onChange={setStage('runD', 1, v.length)} />
              </div>
            </div>
          )}
          <p className="muted small">Risers, runways, steps and podium: Add item below. Steps hold on to the stage edge.</p>
        </>
      )}
      </>}

      {sub === 'audience' && <>
      <div className="section-title">SEATING</div>
      <label className="field">Layout
        <select value={v.seating} disabled={!!tablesApi?.manual} onChange={(e) => setVenue({ seating: e.target.value })}>
          {SEATING.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </label>
      <label className="field">Pax
        <NumInput min="0" presets={[50, 100, 200, 300, 500, 800, 1000, 1500, 2000, 5000]} value={project.info.pax} onChange={(e) => { const n = parseInt(e.target.value, 10); change((p) => ({ ...p, info: { ...p.info, pax: Number.isFinite(n) && n >= 0 ? n : 0 } })); }} />
        <SeatNote seating={seating} layout={v.seating} pax={project.info.pax} />
      </label>
      {lay && !tablesApi?.manual && (
        <details className="spacing" open={!!(v.seatOpts && v.seatOpts[v.seating])}>
          <summary>Spacing & table size</summary>
          <div className="spacing-grid">
            {lay.kind !== 'chair' && <label>{lay.kind === 'desk' ? 'Table W × D (m)' : 'Table size (m)'}<div className="pair"><NumInput aria-label="Table size" min="0.3" step="0.1" presets={lay.kind === 'round' ? [1.5, 1.8, 2.1, 2.4] : undefined} value={lay.size} onChange={setSeatOpt('size')} />{lay.kind === 'desk' && <><span>×</span><NumInput aria-label="Table depth" min="0.3" step="0.05" value={lay.depth} onChange={setSeatOpt('depth')} /></>}</div></label>}
            {lay.kind !== 'chair' && <label>Seats per table<NumInput aria-label="Seats per table" min="1" max="30" presets={lay.kind === 'round' ? [6, 8, 10, 12] : undefined} value={lay.seats} onChange={setSeatOpt('seats')} /></label>}
            {!lay.special && <label>Spacing across × front-to-back (m, centre to centre)<div className="pair"><NumInput aria-label="Spacing across" min="0.4" step="0.1" value={lay.dx} onChange={setSeatOpt('dx')} /><span>×</span><NumInput aria-label="Spacing front to back" min="0.4" step="0.1" value={lay.dy} onChange={setSeatOpt('dy')} /></div></label>}
            {!lay.special && <label>Centre aisle (m, 0 = none)<NumInput aria-label="Centre aisle" min="0" step="0.5" presets={[0, 1.5, 2, 3]} value={lay.aisle} onChange={setSeatOpt('aisle')} /></label>}
            <label>Gap in front of the stage (m)<NumInput aria-label="Gap in front of the stage" min="0" step="0.5" presets={[1.5, 2.5, 4, 6]} value={lay.front} onChange={setSeatOpt('front')} /></label>
          </div>
          {v.seatOpts && v.seatOpts[v.seating] && <button className="linkbtn" onClick={resetSeatOpts}>Back to standard spacing</button>}
        </details>
      )}
      {tablesApi && v.seating !== 'none' && <TablesBox tablesApi={tablesApi} seating={seating} />}
      </>}

      {sub === 'doors' && <>
        <div className="section-title">DOORS</div>
        {project.items.filter((i) => i.type === 'door').length === 0 && <p className="muted small">No doors yet. Add one, then tap the plan on a wall.</p>}
        {project.items.filter((i) => i.type === 'door').map((d, k) => (
          <div key={d.id} className="door-row">
            <b>{d.name || `Door ${k + 1}`}</b>
            <button className="btn small" onClick={() => (onLook ? onLook(d.id) : onSelect(d.id))} title="Fly the 3D camera to this door">Look</button>
            <button className={'btn small' + (d.open ? ' primary' : '')} onClick={() => change((p) => ({ ...p, items: p.items.map((i) => (i.id === d.id ? { ...i, open: !i.open } : i)) }))}>{d.open ? 'Close' : 'Open'}</button>
          </div>
        ))}
        <button className={'btn' + (placing === 'door' ? ' primary' : '')} onClick={() => setPlacing(placing === 'door' ? null : 'door')}>+ Add door</button>
        {project.items.some((i) => i.type === 'door') && <button className="btn small" onClick={() => { const all = project.items.filter((i) => i.type === 'door').every((i) => i.open); change((p) => ({ ...p, items: p.items.map((i) => (i.type === 'door' ? { ...i, open: !all } : i)) })); }}>Open / close all</button>}
      </>}

      {sub !== 'doors' && <>
      <div className="section-title">{sub === 'more' ? 'ALL ITEMS' : 'ITEMS'}</div>
      <label className="field">Add item
        <select value={placing || ''} onChange={(e) => setPlacing(e.target.value || null)}>
          <option value="">Choose item…</option>
          {ITEM_GROUPS.filter(([g]) => SUB_GROUPS[sub].includes(g)).map(([g, gl]) => <optgroup key={g} label={gl}>{ITEM_TYPES.filter((t) => t.group === g && t.id !== 'door' && (!t.dept || t.id === 'scaffold')).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</optgroup>)}
        </select>
        {placing ? <span className="hint">Tap the plan to place a {itemType(placing).label.toLowerCase()}. <button className="linkbtn" onClick={() => setPlacing(null)}>Done</button></span> : <span className="muted">Then tap the plan to place it. Click it to set W × D × H.</span>}
      </label>

      {project.items.length > 0 && (
        <div className="chips">
          {Object.entries(counts).filter(([type]) => SUB_GROUPS[sub].includes(itemType(type).group) && type !== 'door').map(([type, n]) => (
            <button key={type} className="chip" onClick={() => onSelect(project.items.find((i) => i.type === type).id)}>
              {itemType(type).label}{n > 1 ? ` ×${n}` : ''}
            </button>
          ))}
        </div>
      )}
      </>}
    </div>
  );
}

// Trace from plan: load a PDF / photo, set its scale with two clicks, click the corners.
function TraceBox({ u, traceApi, venue }) {
  const file = useRef(null);
  const [busy, setBusy] = useState('');
  const [dist, setDist] = useState('');
  const st = traceApi && traceApi.state;
  if (!traceApi) return null;
  async function load(e) {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    setBusy('Opening the plan…');
    try { await traceApi.load(f); setBusy(''); } catch (err) { setBusy(err.message || 'Could not open that file.'); }
  }
  return (
    <div className="trace-box">
      <div className="section-title">TRACE FROM PLAN</div>
      <input ref={file} type="file" accept="application/pdf,.pdf,image/*" hidden onChange={load} aria-label="Venue plan file" />
      {!u && <><button className="btn small" onClick={() => file.current.click()}>📄 Load venue plan (PDF or photo)</button><p className="hint small">Put the venue's floor plan under your layout, set its scale, then click the room corners.</p></>}
      {busy && <p className="muted small">{busy}</p>}
      {u && (
        <>
          {st && st.mode === 'scale' && (
            <div className="trace-step">
              <b>Step 1 · Set the scale</b>
              {st.pts.length < 2 ? <span className="small">Click both ends of a length you know on the plan (e.g. the room width).</span> : (
                <>
                  <span className="small">How long is that line in real life?</span>
                  <div className="pair">
                    <input aria-label="Real length in metres" type="number" min="0.1" step="0.1" placeholder="metres" value={dist} onChange={(e) => setDist(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && Number(dist) > 0) { traceApi.applyScale(Number(dist)); setDist(''); } }} autoFocus />
                    <button className="btn small primary" disabled={!(Number(dist) > 0)} onClick={() => { traceApi.applyScale(Number(dist)); setDist(''); }}>Set scale</button>
                  </div>
                </>
              )}
              <div className="pair"><button className="linkbtn" onClick={traceApi.undoPoint} disabled={!st.pts.length}>Undo point</button><button className="linkbtn" onClick={traceApi.cancel}>Cancel</button></div>
            </div>
          )}
          {st && st.mode === 'trace' && (
            <div className="trace-step">
              <b>Step 2 · Click the room corners</b>
              <span className="small">{st.pts.length} corner{st.pts.length === 1 ? '' : 's'}. Walls snap straight. Click the first corner again to finish.</span>
              <div className="pair">
                <button className="btn small primary" disabled={st.pts.length < 3} onClick={() => traceApi.finish()}>Finish room</button>
                <button className="linkbtn" onClick={traceApi.undoPoint} disabled={!st.pts.length}>Undo point</button>
                <button className="linkbtn" onClick={traceApi.cancel}>Cancel</button>
              </div>
            </div>
          )}
          {!st && (
            <div className="pair wrap">
              <button className="btn small" onClick={traceApi.startScale}>{u.scaled ? 'Re-set scale' : '1 · Set scale'}</button>
              <button className={'btn small' + (u.scaled ? ' primary' : '')} onClick={traceApi.startTrace}>{venue.shape === 'custom' ? 'Trace again' : '2 · Trace room'}</button>
            </div>
          )}
          <label className="small trace-op">Plan visibility<Range min="0.1" max="1" step="0.05" value={u.opacity ?? 0.5} onChange={(e) => traceApi.set({ opacity: Number(e.target.value) })} aria-label="Plan visibility" /></label>
          <div className="pair wrap">
            <button className="linkbtn" onClick={() => traceApi.set({ show: u.show === false })}>{u.show === false ? 'Show plan' : 'Hide plan'}</button>
            <button className="linkbtn" onClick={traceApi.rotate}>Rotate 90°</button>
            <button className="linkbtn" onClick={() => file.current.click()}>Other file</button>
            <button className="linkbtn danger" onClick={traceApi.remove}>Remove plan</button>
          </div>
          {!u.scaled && !st && <p className="hint small">Set the scale first, so the traced room has the real size.</p>}
        </>
      )}
    </div>
  );
}

export function TablesBox({ tablesApi, seating }) {
  if (!tablesApi.manual) {
    return (
      <div className="tables-box">
        <button className="btn small" onClick={tablesApi.makeManual} disabled={!seating.units.length}>✋ Edit tables by hand</button>
        <p className="hint small">Copies the tables on the plan so you can move, turn, resize, add or delete each one. After that, Pax no longer rearranges them.</p>
      </div>
    );
  }
  const unit = { round: 'tables', chair: 'chairs', desk: 'desks', high: 'high tables' }[seating.kind] || 'tables';
  return (
    <div className="tables-box on">
      <b>✋ Tables edited by hand</b>
      <span className="muted small">{seating.units.length} {unit}{seating.placedSeats ? ` · ${seating.placedSeats} seats` : ''}. Click one to move it, or set its size and seats on the right.</span>
      <div className="pair">
        <button className="btn small primary" onClick={tablesApi.add}>+ Add table</button>
        <button className="btn small" onClick={tablesApi.backToAuto}>Back to automatic</button>
      </div>
    </div>
  );
}

function SeatNote({ seating, layout, pax }) {
  if (layout === 'none') return null;
  if (seating.manual) return <span className="muted">Pax {pax || 0} · tables are set by hand{seating.placedSeats ? ` (${seating.placedSeats} seats)` : ''}.</span>;
  if (!pax) return <span className="muted">Type the pax to place seating.</span>;
  const unit = { round: 'tables', chair: 'chairs', desk: 'desks', high: 'high tables' }[seating.kind];
  if (seating.fits) return <span className="ok">✓ {seating.units.length} {unit} placed · room fits about {seating.capacity}</span>;
  return <span className="error">⚠ Room fits about {seating.capacity}. {seating.short} pax short.</span>;
}
