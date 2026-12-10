// Left panel → LED / Video tab: walls, screens, SHOW LED content and totals.
import { Fragment } from 'react';
import { wallSpec } from '../model/led.js';
import { LedIcon } from './LedIcon.jsx';

export default function LedPanel({ project, library, ledApi, openLibrary, openPreview, onSelect, placing, setPlacing }) {
  const { walls, screens } = project.led;
  const specs = walls.map((w) => ({ w, s: wallSpec(w, library) }));
  const totals = {};
  let weight = 0, power = 0;
  specs.forEach(({ s }) => {
    s.panels.forEach((p) => { totals[p.lib.id] = { lib: p.lib, count: (totals[p.lib.id]?.count || 0) + p.count }; });
    weight += s.weight; power += s.power;
  });

  return (
    <div className="panel-body">
      <button className="btn" onClick={openLibrary}>LED panel library</button>
      <div className="pair">
        <button className="btn primary" onClick={ledApi.addWall} disabled={!library.length} title={library.length ? '' : 'Add a panel to the library first'}>+ LED wall</button>
        <button className={'btn' + (placing?.type === 'tv' ? ' primary' : '')} onClick={() => setPlacing(placing?.type === 'tv' ? null : { type: 'tv' })}>+ TV / monitor</button>
      </div>
      {!library.length && <p className="muted small">Add your panels (e.g. 1000 × 500 and 500 × 500 mm) in the LED panel library first.</p>}
      {placing?.type === 'tv' && <span className="hint">Tap the plan to place a screen. <button className="linkbtn" onClick={() => setPlacing(null)}>Done</button></span>}

      <div className="section-title">LED WALLS ({walls.length})</div>
      {specs.map(({ w, s }) => (
        <button key={w.id} className="row-btn" onClick={() => onSelect({ kind: 'wall', id: w.id })}>
          <LedIcon size={20} />
          <span className="grow">{w.name}<span className="muted small"><br />{s.widthM} × {s.heightM} m · {s.pxW} × {s.pxH} px</span></span>
          {s.warnings.length > 0 && <span className="error" title={s.warnings.join('\n')}>⚠</span>}
        </button>
      ))}

      <div className="section-title">SCREENS ({screens.length})</div>
      {screens.map((t) => (
        <button key={t.id} className="row-btn" onClick={() => onSelect({ kind: 'screen', id: t.id })}>
          <span className="grow">{t.name || 'Screen'}<span className="muted small"> · {t.size}" · {t.use}</span></span>
        </button>
      ))}

      <div className="section-title">SHOW LED</div>
      <div className="pair">
        <label className="check"><input type="checkbox" checked={project.led.showLed} onChange={ledApi.toggleShow} />Show content</label>
        <button className="btn small" onClick={openPreview}>Front view</button>
      </div>
      <label className="btn upload small">{project.led.content ? 'Change test image' : 'Upload test image / logo'}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={ledApi.uploadContent} /></label>
      {project.led.content && <button className="linkbtn" onClick={ledApi.clearContent}>Use the test pattern instead</button>}

      {Object.keys(totals).length > 0 && (
        <>
          <div className="section-title">TOTALS</div>
          <dl className="summary">
            {Object.values(totals).map((t) => <Fragment key={t.lib.id}><dt>{t.lib.model || `${t.lib.panelW}×${t.lib.panelH}`}</dt><dd>{t.count} panels</dd></Fragment>)}
            <dt>Weight</dt><dd>{Math.round(weight)} kg</dd>
            <dt>Power (max)</dt><dd>{(power / 1000).toFixed(1)} kW</dd>
          </dl>
        </>
      )}
    </div>
  );
}
