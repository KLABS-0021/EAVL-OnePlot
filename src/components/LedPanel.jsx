// Left panel → LED / Video tab: walls, screens, SHOW LED content and totals.
import { Fragment } from 'react';
import { wallSpec } from '../model/led.js';
import { LedIcon } from './LedIcon.jsx';

export default function LedPanel({ project, library, ledApi, openLibrary, openPreview, onSelect, placing, setPlacing, videoHere = true }) {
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
      <label className="check"><input type="checkbox" checked={!!project.led.testPattern} onChange={ledApi.toggleTest} />Test pattern (shows each wall's resolution)</label>
      <label className="btn upload small">{project.led.content || project.led.video ? 'Change key visual' : 'Import key visual (picture or video)'}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,video/mp4,video/webm,video/quicktime" onChange={ledApi.uploadContent} /></label>
      {project.led.video && (videoHere
        ? <p className="muted small">Video: {project.led.video.name} ({project.led.video.mb} MB) · saved on this device only, plays muted on a loop.</p>
        : <p className="error small">The video “{project.led.video.name}” was imported on another device, so it isn't on this one. Import it again here to see it.</p>)}
      {(project.led.content || project.led.video) && <button className="linkbtn" onClick={ledApi.clearContent}>Remove the key visual</button>}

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
