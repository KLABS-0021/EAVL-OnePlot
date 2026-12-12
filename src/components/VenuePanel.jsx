// Left panel → Venue tab: simple dropdowns and typed values.
import { STAGE_PRESETS, SEATING } from '../model/project.js';
import { ITEM_TYPES, itemType } from '../model/items.js';
import NumInput from './NumInput.jsx';

const num = (v, min, max) => { const n = parseFloat(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null; };

export default function VenuePanel({ project, change, seating, placing, setPlacing, onSelect, tablesApi }) {
  const v = project.venue;
  const setVenue = (patch) => change((p) => ({ ...p, venue: { ...p.venue, ...patch } }));
  const setNum = (key, min, max) => (e) => { const n = num(e.target.value, min, max); if (n !== null) setVenue({ [key]: n }); };

  function setStagePreset(id) {
    const pr = STAGE_PRESETS.find((s) => s.id === id);
    if (id === 'custom') setVenue({ stage: { preset: 'custom', w: v.stage.w || 10, d: v.stage.d || 5 } });
    else setVenue({ stage: { preset: id, w: pr.w, d: pr.d } });
  }
  const setStageNum = (key) => (e) => { const n = num(e.target.value, 1, 60); if (n !== null) setVenue({ stage: { ...v.stage, [key]: n } }); };

  const counts = {};
  project.items.forEach((it) => { counts[it.type] = (counts[it.type] || 0) + 1; });

  return (
    <div className="panel-body">
      <label className="field">Room shape
        <select value={v.shape} onChange={(e) => setVenue({ shape: e.target.value })}>
          <option value="rect">Rectangle</option>
          <option value="L">L-shape</option>
        </select>
      </label>

      <div className="field">
        <span>Room size (m)</span>
        <div className="pair">
          <NumInput aria-label="Room width in metres" min="4" max="200" step="0.5" value={v.width} onChange={setNum('width', 4, 200)} />
          <span>×</span>
          <NumInput aria-label="Room length in metres" min="4" max="200" step="0.5" value={v.length} onChange={setNum('length', 4, 200)} />
        </div>
      </div>

      {v.shape === 'L' && (
        <div className="field">
          <span>Corner cut-out, back right (m)</span>
          <div className="pair">
            <NumInput aria-label="Cut-out width" min="1" step="0.5" value={v.cutWidth} onChange={setNum('cutWidth', 1, v.width - 1)} />
            <span>×</span>
            <NumInput aria-label="Cut-out length" min="1" step="0.5" value={v.cutLength} onChange={setNum('cutLength', 1, v.length - 1)} />
          </div>
        </div>
      )}

      <label className="field">Stage
        <select value={v.stage.preset} onChange={(e) => setStagePreset(e.target.value)}>
          {STAGE_PRESETS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </label>
      {v.stage.preset === 'custom' && (
        <div className="pair">
          <NumInput aria-label="Stage width" min="1" step="0.5" value={v.stage.w} onChange={setStageNum('w')} />
          <span>×</span>
          <NumInput aria-label="Stage depth" min="1" step="0.5" value={v.stage.d} onChange={setStageNum('d')} />
        </div>
      )}

      <label className="field">Seating
        <select value={v.seating} disabled={!!tablesApi?.manual} onChange={(e) => setVenue({ seating: e.target.value })}>
          {SEATING.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </label>

      <label className="field">Pax
        <NumInput min="0" presets={[50, 100, 200, 300, 500, 800, 1000, 1500, 2000, 5000]} value={project.info.pax} onChange={(e) => { const n = parseInt(e.target.value, 10); change((p) => ({ ...p, info: { ...p.info, pax: Number.isFinite(n) && n >= 0 ? n : 0 } })); }} />
        <SeatNote seating={seating} layout={v.seating} pax={project.info.pax} />
      </label>
      {tablesApi && v.seating !== 'none' && <TablesBox tablesApi={tablesApi} seating={seating} />}

      <label className="field">Add building item
        <select value={placing || ''} onChange={(e) => setPlacing(e.target.value || null)}>
          <option value="">Choose item…</option>
          {ITEM_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        {placing ? <span className="hint">Tap the plan to place a {itemType(placing).label.toLowerCase()}. <button className="linkbtn" onClick={() => setPlacing(null)}>Done</button></span> : <span className="muted">Then tap the plan to place it.</span>}
      </label>

      {project.items.length > 0 && (
        <div className="chips">
          {Object.entries(counts).map(([type, n]) => (
            <button key={type} className="chip" onClick={() => onSelect(project.items.find((i) => i.type === type).id)}>
              {itemType(type).label}{n > 1 ? ` ×${n}` : ''}
            </button>
          ))}
        </div>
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
