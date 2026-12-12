// Left panel in 3D: building settings (heights, colours, ceiling, people, haze).
import NumInput from './NumInput.jsx';
import { settings3d } from '../three/build.js';
import { TablesBox } from './VenuePanel.jsx';

const FLOORS = [['#7A3B46', 'Ballroom carpet'], ['#3A4A6B', 'Blue carpet'], ['#5E5A55', 'Grey carpet'], ['#B89B72', 'Wood'], ['#D9D6CF', 'Marble'], ['#1C1D20', 'Black']];
const WALLS = [['#EEEBE4', 'Cream'], ['#FFFFFF', 'White'], ['#C9C3B8', 'Beige'], ['#3A3D44', 'Dark grey'], ['#16171A', 'Black drape']];

export default function View3DPanel({ project, change, tablesApi, seating }) {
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
      <p className="hint small">The 3D model is built from your 2D layout. Click an item, then use Move · Rotate · Height · Scale (top left of the 3D view) or type exact numbers on the right. Both views stay in sync.</p>
      <h4>Room</h4>
      <div className="row2">
        <label className="field">Wall height (m)<NumInput aria-label="Wall height" min="2.5" max="30" step="0.1" presets={[4, 5, 6, 7, 8, 10, 12]} value={s.wallH} onChange={(e) => set({ wallH: Number(e.target.value) })} /></label>
        <label className="field">Stage height (m)<NumInput aria-label="Stage height" min="0" max="3" step="0.1" presets={[0.4, 0.6, 0.8, 1, 1.2, 1.5]} value={s.stageH} onChange={(e) => set({ stageH: Number(e.target.value) })} /></label>
      </div>
      <label className="check"><input type="checkbox" checked={s.ceiling} onChange={(e) => set({ ceiling: e.target.checked })} /> Ceiling (seen from inside)</label>
      <label className="check"><input type="checkbox" checked={s.people} onChange={(e) => set({ people: e.target.checked })} /> People at the tables</label>
      <label className="check"><input type="checkbox" checked={s.edges} onChange={(e) => set({ edges: e.target.checked })} /> SketchUp-style edges</label>
      <label className="check"><input type="checkbox" checked={s.labels} onChange={(e) => set({ labels: e.target.checked })} /> Names on lights, speakers, trusses, LED</label>
      {tablesApi && seating && project.venue.seating !== 'none' && <><h4>Tables</h4><TablesBox tablesApi={tablesApi} seating={seating} /></>}
      <h4>Floor / carpet</h4>
      <Swatches list={FLOORS} value={s.floorColor} field="floorColor" />
      <h4>Walls</h4>
      <Swatches list={WALLS} value={s.wallColor} field="wallColor" />
      <h4>Drape behind stage</h4>
      <Swatches list={[['#16171A', 'Black'], ['#2B2140', 'Purple'], ['#3B1212', 'Red'], ['#F2F2F2', 'White']]} value={s.drapeColor} field="drapeColor" />
      <h4>SHOW LIGHT haze <span className="muted">{Math.round(s.haze * 100)}%</span></h4>
      <input className="sl-range" type="range" min="0" max="1" step="0.05" aria-label="Haze" value={s.haze} onChange={(e) => set({ haze: Number(e.target.value) }, false)} />
      <p className="hint small">Heights: click a truss, stage, riser, flown speaker or LED wall, then use Height (or type it on the right). Lights hang under their truss.</p>
    </div>
  );
}
