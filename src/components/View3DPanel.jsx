// Left panel in 3D: building settings (heights, colours, ceiling, people, haze).
import { useState } from 'react';
import Range from './Range.jsx';
import { MODEL_TYPES, MODEL_UNITS, MAX_MODEL_MB, saveModelFile } from '../three/refModel.js';
import { tell } from './Dialog.jsx';
import NumInput from './NumInput.jsx';
import { settings3d } from '../three/build.js';
import { TablesBox } from './VenuePanel.jsx';

const FLOORS = [['#7A3B46', 'Ballroom carpet'], ['#3A4A6B', 'Blue carpet'], ['#5E5A55', 'Grey carpet'], ['#B89B72', 'Wood'], ['#D9D6CF', 'Marble'], ['#1C1D20', 'Black']];
const WALLS = [['#EEEBE4', 'Cream'], ['#FFFFFF', 'White'], ['#C9C3B8', 'Beige'], ['#3A3D44', 'Dark grey'], ['#16171A', 'Black drape']];

export default function View3DPanel({ project, change, tablesApi, seating, modelInfo = null, moving = false, setMoving = () => {} }) {
  const s = settings3d(project);
  const set = (patch, record = true) => change((p) => ({ ...p, view3d: { ...settings3d(p), ...patch } }), record);
  const Swatches = ({ list, value, field }) => (
    <div className="v3-swatches">
      {list.map(([c, label]) => <button key={c} title={label} aria-label={label} className={'v3-sw' + (value.toUpperCase() === c.toUpperCase() ? ' on' : '')} style={{ background: c }} onClick={() => set({ [field]: c })} />)}
      <label className="v3-sw v3-any" title="Any colour"><input type="color" aria-label={`Any ${field}`} value={value} onChange={(e) => set({ [field]: e.target.value }, false)} /></label>
    </div>
  );
  return (
    <div className="panel-body v3-panel">
      <ModelBox project={project} change={change} info={modelInfo} moving={moving} setMoving={setMoving} />
      <p className="hint small">The 3D model is built from your 2D layout. Click an item, then use Move · Rotate · Height · Scale (top left of the 3D view) or type exact numbers on the right. Both views stay in sync.</p>
      <h4>Room</h4>
      <div className="row2">
        <label className="field">Wall height (m)<NumInput aria-label="Wall height" min="2.5" max="30" step="0.1" presets={[4, 5, 6, 7, 8, 10, 12]} value={s.wallH} onChange={(e) => set({ wallH: Number(e.target.value) })} /></label>
        <label className="field">Stage height (m)<NumInput aria-label="Stage height" min="0" max="3" step="0.1" presets={[0.4, 0.6, 0.8, 1, 1.2, 1.5]} value={s.stageH} onChange={(e) => set({ stageH: Number(e.target.value) })} /></label>
      </div>
      <label className="check"><input type="checkbox" checked={s.ceiling} onChange={(e) => set({ ceiling: e.target.checked })} /> Ceiling (seen from inside)</label>
      <label className="check"><input type="checkbox" checked={s.people} onChange={(e) => set({ people: e.target.checked })} /> People at the tables</label>
      <label className="check"><input type="checkbox" checked={s.edges} onChange={(e) => set({ edges: e.target.checked })} /> SketchUp-style edges</label>
      <label className="check"><input type="checkbox" checked={s.labels} onChange={(e) => set({ labels: e.target.checked })} /> Names above items</label>
      {tablesApi && seating && project.venue.seating !== 'none' && <><h4>Tables</h4><TablesBox tablesApi={tablesApi} seating={seating} /></>}
      <h4>Floor / carpet</h4>
      <Swatches list={FLOORS} value={s.floorColor} field="floorColor" />
      <label className="field">Ceiling downlights (house lights)<NumInput min="0" max="400" step="1" aria-label="Number of ceiling downlights" presets={[0, 12, 24, 36, 48, 64, 96]} value={s.downlights ?? 24} onChange={(e) => { const n = Math.round(Number(e.target.value)); if (Number.isFinite(n) && n >= 0) set({ downlights: n }); }} /></label>
      <label className="field">Pattern<select value={s.floorPattern || 'plain'} onChange={(e) => set({ floorPattern: e.target.value })}>
        <option value="plain">Plain</option><option value="hotel">Hotel carpet (swirl)</option><option value="diamond">Carpet (diamond)</option><option value="wood">Wood boards</option><option value="marble">Marble</option><option value="tile">Tiles</option>
      </select></label>
      <h4>Walls</h4>
      <Swatches list={WALLS} value={s.wallColor} field="wallColor" />
      <h4>Drape behind stage</h4>
      <Swatches list={[['#16171A', 'Black'], ['#2B2140', 'Purple'], ['#3B1212', 'Red'], ['#F2F2F2', 'White']]} value={s.drapeColor} field="drapeColor" />
      <h4>SHOW LIGHT haze <span className="muted">{Math.round(s.haze * 100)}%</span></h4>
      <Range min="0" max="1" step="0.05" aria-label="Haze" value={s.haze} onChange={(e) => set({ haze: Number(e.target.value) }, false)} />
      <p className="hint small">Heights: click a truss, stage, riser, flown speaker or LED wall, then use Height (or type it on the right). Lights hang under their truss.</p>
    </div>
  );
}

// SketchUp model: import an export (DAE / OBJ / FBX / glTF), then line it up with the room.
function ModelBox({ project, change, info, moving, setMoving }) {
  const m = project.view3d && project.view3d.model;
  const [busy, setBusy] = useState('');
  const setM = (patch, rec = true) => change((p) => ({ ...p, view3d: { ...(p.view3d || {}), model: { ...p.view3d.model, ...patch } } }), rec);
  async function pick(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_MODEL_MB * 1048576) { tell(`That model is ${Math.round(file.size / 1048576)} MB. Please export a lighter one (under ${MAX_MODEL_MB} MB): hide people, plants and furniture you don't need.`); return; }
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!['dae', 'obj', 'fbx', 'glb', 'gltf'].includes(ext)) { tell('Please choose a DAE, OBJ, FBX or glTF / GLB file. In SketchUp: File → Export → 3D Model.'); return; }
    setBusy('Loading the model…');
    try {
      const rec = await saveModelFile(file);
      change((p) => ({ ...p, view3d: { ...(p.view3d || {}), model: rec } }));
    } catch { tell('Could not save that model on this device.'); }
    setBusy('');
  }
  function remove() { change((p) => ({ ...p, view3d: { ...(p.view3d || {}), model: null } })); } // the file itself stays for Undo; it is tidied away later
  return (
    <div className="model-box">
      <h4>SketchUp model</h4>
      {!m && <p className="muted small">Show your SketchUp design as a see-through guide, then plot trusses, lights and LED on top. In SketchUp: File → Export → 3D Model → DAE (Collada) or OBJ. FBX and GLB work too.</p>}
      <label className="btn small upload">{m ? 'Change model' : 'Import 3D model'}<input type="file" accept={MODEL_TYPES} onChange={pick} /></label>
      {busy && <p className="muted small">{busy}</p>}
      {m && (
        <>
          <p className="small"><b>{m.name}</b> <span className="muted">({m.mb} MB)</span>{info && info.ok && info.w ? <span className="muted"> · {info.w} × {info.d} m, {info.h} m high</span> : null}</p>
          {info && info.missing && <p className="error small">This model was imported on another device. Import it again here to see it.</p>}
          {info && info.error && <p className="error small">Could not read this file: {info.error}</p>}
          <label className="check"><input type="checkbox" checked={m.show !== false} onChange={(e) => setM({ show: e.target.checked })} /> Show the model</label>
          <label className="field">Units in the file
            <select value={m.units || 'auto'} onChange={(e) => setM({ units: e.target.value })}>{MODEL_UNITS.map(([id, label]) => <option key={id} value={id}>{label}{id === 'auto' && info && info.units ? ` (${info.units})` : ''}</option>)}</select>
          </label>
          <button className={'btn small' + (moving ? ' primary' : '')} aria-pressed={moving} onClick={() => setMoving(!moving)}>{moving ? '✓ Done placing' : 'Move it in the 3D view'}</button>
          {moving && <p className="hint small">Drag the arrows. Use Rotate and Height at the top of the 3D view to turn or raise it.</p>}
          <div className="row2">
            <button className="btn small" onClick={() => setM({ tipX: ((Number(m.tipX) || 0) + 270) % 360 })} title="The model is lying down? Tip it a quarter turn">Stand it up</button>
            <button className="btn small" onClick={() => setM({ tipZ: ((Number(m.tipZ) || 0) + 90) % 360 })} title="The model is on its side? Roll it a quarter turn">Roll to the side</button>
          </div>
          <span className="muted small">See-through {Math.round((m.opacity ?? 0.6) * 100)}%</span>
          <Range min="0.1" max="1" step="0.05" aria-label="Model opacity" value={m.opacity ?? 0.6} onChange={(e) => setM({ opacity: Number(e.target.value) }, false)} />
          <div className="row2">
            <label className="field">Move X (m)<NumInput aria-label="Model X" step="0.1" value={m.x || 0} onChange={(e) => setM({ x: Number(e.target.value) || 0 })} /></label>
            <label className="field">Move Y (m)<NumInput aria-label="Model Y" step="0.1" value={m.y || 0} onChange={(e) => setM({ y: Number(e.target.value) || 0 })} /></label>
          </div>
          <div className="row2">
            <label className="field">Raise (m)<NumInput aria-label="Model raise" step="0.1" value={m.lift || 0} onChange={(e) => setM({ lift: Number(e.target.value) || 0 })} /></label>
            <label className="field">Turn (°)<NumInput aria-label="Model turn" step="1" presets={[0, 90, 180, 270]} value={m.rot || 0} onChange={(e) => setM({ rot: Number(e.target.value) || 0 })} /></label>
          </div>
          <p className="muted small">The model is a guide: clicks go through it. It's saved on this device only. Its back-left corner starts at the room's back-left corner.</p>
          <button className="linkbtn" onClick={remove}>Remove the model</button>
        </>
      )}
    </div>
  );
}
