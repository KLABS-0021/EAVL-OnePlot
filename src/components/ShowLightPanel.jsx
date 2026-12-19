// SHOW LIGHT controls (left panel while SHOW LIGHT is on).
// Settings apply to the selected lights, or to every light when nothing is selected.
import Range from './Range.jsx';
import { useState } from 'react';
import { useSettings, setSettings } from '../store/settings.js';
import { SWATCHES, GOBOS, MOVES } from '../model/showlight.js';
import { LOOK_PALETTES } from '../model/looks.js';

export default function ShowLightPanel({ show, move: moveProp, target, current, api, playing, setPlaying, lookPlay = { on: false, sec: 6 }, setLookPlay = () => {} }) {
  const appSet = useSettings();
  const [name, setName] = useState('');
  const move = moveProp || show.move || { type: 'none', speed: 1, size: 3 };
  const looks = show.looks || [];
  return (
    <div className="panel-body sl">
      <div className="sl-target">
        <span><b>{target.count}</b> {target.count === 1 ? 'light' : 'lights'} · {target.label}</span>
        <span className="hint small">Select lights on the plot (click, or drag a box) to change only those. Drag the ✚ aim points to point them.</span>
      </div>

      <h4>Designed looks</h4>
      <p className="muted small sl-tip">Pick a colour pair. Front light stays warm white for faces; back and side light carry the colour. Makes 4 looks: Walk-in, Speech, Show, Party.</p>
      <div className="sl-pals" role="group" aria-label="Designed looks colour pair">
        {LOOK_PALETTES.map((p) => (
          <button key={p.id} className={'sl-pal' + (show.palette === p.id ? ' on' : '')} title={p.name} aria-label={`Make looks in ${p.name}`} aria-pressed={show.palette === p.id} onClick={() => api.designLooks(p.id)}>
            <i style={{ background: p.a }} /><i style={{ background: p.b }} />
          </button>
        ))}
      </div>

      <h4>Colour{current.mixed.color && <Mixed />}</h4>
      <div className="sl-swatches">
        {SWATCHES.map((c) => (
          <button key={c.hex} className={'sl-sw' + (current.color.toUpperCase() === c.hex ? ' on' : '')} style={{ background: c.hex }} title={c.name} aria-label={c.name} onClick={() => api.apply({ color: c.hex })} />
        ))}
        <label className="sl-sw sl-any" title="Any colour">
          <input type="color" aria-label="Any colour" value={current.color} onChange={(e) => api.apply({ color: e.target.value.toUpperCase() }, false)} onBlur={() => api.commit()} />
        </label>
      </div>

      <h4>Intensity <span className="muted">{current.mixed.intensity ? 'mixed' : `${current.intensity}%`}</span></h4>
      <Range min="0" max="100" step="1" aria-label="Intensity" value={current.intensity}
        onChange={(e) => api.apply({ intensity: Number(e.target.value) }, false)} onPointerUp={() => api.commit()} onKeyUp={() => api.commit()} />

      <h4>Beam width (zoom) <span className="muted">{current.mixed.width ? 'mixed' : `${Math.max(current.zoom[0], Math.min(current.zoom[1], current.width))}°`} · range {current.zoom[0]}–{current.zoom[1]}°</span></h4>
      <Range min={current.zoom[0]} max={Math.max(current.zoom[1], current.zoom[0] + 1)} step={current.zoom[1] <= 6 ? 0.5 : 1} aria-label="Beam width" value={Math.max(current.zoom[0], Math.min(current.zoom[1], current.width))}
        onChange={(e) => api.apply({ width: Number(e.target.value) }, false)} onPointerUp={() => api.commit()} onKeyUp={() => api.commit()} />
      <div className="sl-scale small muted"><span>Narrow</span><span>Wide</span></div>

      {current.hasModes && (
        <>
          <h4>Mode (hybrid){current.mixed.mode && <Mixed />}</h4>
          <div className="seg sl-seg">
            {[['beam', 'Beam'], ['spot', 'Spot'], ['wash', 'Wash']].map(([id, label]) => <button key={id} className={current.mode === id ? 'on' : ''} onClick={() => api.apply({ mode: id, ...(id === 'beam' ? { width: current.zoom[0] } : id === 'wash' ? { width: Math.min(current.zoom[1], 30), gobo: 'open' } : {}) })}>{label}</button>)}
          </div>
        </>
      )}
      {current.prisms.length > 0 && (
        <>
          <h4>Prism{current.mixed.prism && <Mixed />}</h4>
          <div className="seg sl-seg">
            <button className={!Number(current.prism) ? 'on' : ''} onClick={() => api.apply({ prism: 0 })}>Off</button>
            {current.prisms.map((n) => <button key={n} className={Number(current.prism) === n ? 'on' : ''} onClick={() => api.apply({ prism: n })}>{n}-facet</button>)}
          </div>
        </>
      )}
      {current.styles.includes('cells') && <p className="hint small">LED bars only tilt: all cells shoot straight out from the bar. Turn the bar (Properties → rotate) to change direction.</p>}
      {current.styles.includes('strip') && <p className="hint small">Pixel batten: a wide frosted wash along its length.</p>}
      <h4>Gobo / effect{current.mixed.gobo && <Mixed />}</h4>
      <div className="seg sl-seg sl-gobos">
        {GOBOS.map((g) => <button key={g.id} className={current.gobo === g.id ? 'on' : ''} onClick={() => api.apply({ gobo: g.id })}>{g.label}</button>)}
        {show.logoGobo && <button className={'sl-logo' + (current.gobo === 'logo' ? ' on' : '')} onClick={() => api.apply({ gobo: 'logo' })} title={`Custom gobo: ${show.logoGobo.name}`}><img src={show.logoGobo.data} alt="" />Logo</button>}
      </div>
      <div className="pair sl-logo-row">
        <label className="btn small upload" title="A client logo as a custom glass gobo (e.g. for the Jun Pro Beam 230). Light parts of the picture let light through.">{show.logoGobo ? 'Change logo gobo' : '+ Custom gobo (client logo)'}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) api.loadLogoGobo(f); }} /></label>
        {show.logoGobo && <label className="check small"><input type="checkbox" checked={!!show.logoGobo.invert} onChange={() => api.invertLogoGobo()} /> Invert</label>}
        {show.logoGobo && <button className="linkbtn danger" onClick={() => api.removeLogoGobo()}>Remove</button>}
      </div>

      {current.canSpin && (
        <>
          <h4>Spin (gobo / prism / lens){current.mixed.spin && <Mixed />}</h4>
          <div className="seg sl-seg">
            {[['off', 'Off'], ['slow', 'Slow'], ['fast', 'Fast']].map(([id, label]) => <button key={id} className={current.spin === id ? 'on' : ''} onClick={() => { api.apply({ spin: id }); if (id !== 'off') setPlaying(true); }}>{label}</button>)}
          </div>
        </>
      )}
      <h4>Aim {target.label === 'selected' ? <span className="muted">these {target.count}</span> : <span className="muted">all lights</span>}</h4>
      <div className="row-actions sl-aim">
        <button className="btn small" onClick={() => api.aimPreset('centre')} title="All on the middle of the stage">Centre stage</button>
        <button className="btn small" onClick={() => api.aimPreset('audience')} title="Spread across the audience floor">Audience</button>
        <button className="btn small" onClick={() => api.aimPreset('fan')} title="Fan out and shoot up to the ceiling">Fan up</button>
        <button className="btn small" onClick={() => api.aimPreset('up')} title="Straight up to the ceiling">Ceiling</button>
        <button className="btn small" onClick={() => api.aimPreset('back')} title="The back wall of the room">Back wall</button>
        <button className="btn small" onClick={() => api.aimPreset('front')} title="The upstage wall behind the stage">Front wall</button>
        <button className="btn small" onClick={() => api.aimPreset('floor')} title="Bring the aim back down to the floor">Floor</button>
        <button className="btn small ghost" onClick={() => api.aimPreset('reset')}>Reset aim</button>
      </div>
      <label className="sl-azrow">Aim height <span className="muted">{current.az === undefined ? 'floor' : current.az >= 49 ? 'to the ceiling' : `${current.az} m`}</span>
        <Range min="0" max="12" step="0.5" aria-label="Aim height above the floor" value={current.az === undefined ? 0 : Math.min(12, current.az)}
          onChange={(e) => api.apply(Number(e.target.value) > 0 ? { az: Number(e.target.value) } : { az: undefined }, false)} onPointerUp={() => api.commit()} onKeyUp={() => api.commit()} />
      </label>
      <p className="muted small sl-tip">In 3D, drag an aim ball to move where a light points. Right-click a ball to hide all aim balls.</p>
      <label className="check sl-dots"><input type="checkbox" checked={appSet.aimDots !== false} onChange={(e) => setSettings({ aimDots: e.target.checked })} />Show aim points (untick for a clean look for the client)</label>

      <h4>Movement <span className="muted">{target.label === 'selected' ? `for these ${target.count} light${target.count > 1 ? 's' : ''}` : 'for all lights'}</span></h4>
      <p className="muted small sl-tip">Select a group (e.g. the beams), pick a movement, then select another group and give it its own.</p>
      <div className="sl-moves">
        {MOVES.map((m) => <button key={m.id} className={'btn small' + (move.type === m.id ? ' primary' : '')} onClick={() => { api.setMove({ type: m.id }); if (m.id !== 'none') setPlaying(true); }}>{m.label}</button>)}
      </div>
      <div className="sl-grid">
        <label>Speed <span className="muted">{move.speed}×</span>
          <Range min="0.2" max="4" step="0.1" aria-label="Movement speed" value={move.speed} onChange={(e) => api.setMove({ speed: Number(e.target.value) }, false)} onPointerUp={() => api.commit()} />
        </label>
        <label>Size <span className="muted">{move.size} m</span>
          <Range min="0.5" max="10" step="0.5" aria-label="Movement size" value={move.size} onChange={(e) => api.setMove({ size: Number(e.target.value) }, false)} onPointerUp={() => api.commit()} />
        </label>
      </div>
      <button className={'btn' + (playing ? '' : ' primary')} onClick={() => setPlaying(!playing)}>{playing ? '❚❚ Pause' : '▶ Play (movement + spin)'}</button>

      <h4>Looks</h4>
      {looks.length > 1 && (
        <div className="sl-playlist">
          <button className={'btn small' + (lookPlay.on ? ' primary' : '')} onClick={() => setLookPlay({ ...lookPlay, on: !lookPlay.on })}>{lookPlay.on ? '■ Stop looks' : '▶ Play looks'}</button>
          <label className="small">every
            <select aria-label="Seconds per look" value={lookPlay.sec} onChange={(e) => setLookPlay({ ...lookPlay, sec: Number(e.target.value) })}>{[3, 4, 6, 8, 10, 15, 20].map((n) => <option key={n} value={n}>{n} s</option>)}</select>
          </label>
        </div>
      )}
      <div className="sl-save">
        <input aria-label="Look name" placeholder={`Look ${looks.length + 1}`} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { api.saveLook(name); setName(''); } }} />
        <button className="btn small primary" onClick={() => { api.saveLook(name); setName(''); }}>Save look</button>
      </div>
      {looks.length === 0 && <p className="hint small">Save the current colours, aims and movement as a look. You can recall it any time and export it.</p>}
      <ul className="sl-looks">
        {looks.map((l, i) => (
          <li key={l.id} className={show.current === l.id ? 'on' : ''}>
            <button className="sl-look-name" onClick={() => api.recallLook(l.id)} title="Recall this look">
              <span className="sl-dots">{lookColours(l).map((c) => <i key={c} style={{ background: c }} />)}</span>
              <span>{i + 1}. {l.name}</span>
              {l.move && l.move.type !== 'none' && <span className="muted small">· {MOVES.find((m) => m.id === l.move.type)?.label}</span>}
            </button>
            <div className="sl-look-actions">
              <button className="btn small ghost" onClick={() => api.updateLook(l.id)} title="Save the current state into this look">Update</button>
              <button className="btn small ghost" onClick={() => api.lookPng(l.id)} title="Download this look as a picture">PNG</button>
              <button className="btn small ghost danger" onClick={() => api.deleteLook(l.id)} aria-label={`Delete ${l.name}`}>×</button>
            </div>
          </li>
        ))}
      </ul>
      {looks.length > 0 && <button className="btn small" onClick={() => api.looksPdf()}>All looks as PDF ({looks.length} {looks.length === 1 ? 'page' : 'pages'})</button>}
      {api.busy && <p className="ex-status">⏳ {api.busy}</p>}
    </div>
  );
}

function lookColours(l) {
  const set = [...new Set(Object.values(l.state || {}).map((s) => (s.color || '#FFFFFF').toUpperCase()))];
  return (set.length ? set : ['#FFFFFF']).slice(0, 5);
}

function Mixed() { return <span className="sl-mixed">mixed</span>; }
