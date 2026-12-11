// Right panel: details of the selected thing (building item, truss or fixture),
// or the project info and venue summary when nothing is selected.
import { Fragment } from 'react';
import { itemType, itemBox } from '../model/items.js';
import { roomArea, SEATING } from '../model/project.js';
import { rangeLabel } from '../model/lx.js';
import { FixtureIcon } from './FixtureIcon.jsx';
import { SpeakerIcon, KindIcon } from './SoundIcon.jsx';
import { MIC_TYPES, SOUND_KINDS, splAt } from '../model/sound.js';
import { wallSpec, STRIP_SIDES, TV_USES, TV_MOUNTS, tvWidth } from '../model/led.js';
import { WallFront } from './LedViews.jsx';
import NumInput from './NumInput.jsx';

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };

export default function PropsPanel({ project, change, sel, onSelect, seating, fixtures, patch, lxApi, soundLib = [], delays = {}, soundApi, ledLib = [], ledApi }) {
  if (sel?.kind === 'wall') return <WallProps project={project} id={sel.id} ledLib={ledLib} ledApi={ledApi} onSelect={onSelect} />;
  if (sel?.kind === 'screen') return <ScreenProps project={project} id={sel.id} ledApi={ledApi} onSelect={onSelect} />;
  if (sel?.kind === 'sitem') return <SoundItemProps project={project} id={sel.id} soundLib={soundLib} delays={delays} soundApi={soundApi} onSelect={onSelect} />;
  if (sel?.kind === 'cable') return <CableProps project={project} id={sel.id} soundApi={soundApi} onSelect={onSelect} />;
  if (sel?.kind === 'item') return <ItemProps project={project} change={change} id={sel.id} onSelect={onSelect} />;
  if (sel?.kind === 'truss') return <TrussProps project={project} id={sel.id} fixtures={fixtures} onSelect={onSelect} lxApi={lxApi} />;
  if (sel?.kind === 'fixture') return <FixtureProps fixture={fixtures.find((f) => f.key === sel.id)} patch={patch} lxApi={lxApi} onSelect={onSelect} />;
  return <ProjectProps project={project} change={change} seating={seating} fixtures={fixtures} soundLib={soundLib} ledLib={ledLib} />;
}

function FixtureProps({ fixture: f, patch, lxApi, onSelect }) {
  if (!f) return null;
  const r = patch.res[f.key];
  const bad = patch.clash.has(f.key);
  return (
    <div className="panel-body">
      <div className="badge-row"><span className="badge" style={{ background: '#1F5FD6' }}>FIXTURE</span></div>
      <div className="pair"><FixtureIcon type={f.type} size={34} /><div><b className="big-name">{f.name}</b><div className="muted">FID {f.fid}</div></div></div>
      <dl className="summary">
        <dt>Model</dt><dd>{f.model}</dd>
        <dt>Mode</dt><dd>{f.mode} · {f.ch}ch</dd>
        <dt>Position</dt><dd>{f.pos || 'Floor'}</dd>
        <dt>DMX</dt><dd className={bad ? 'error' : ''}><b>{rangeLabel(r)}</b>{bad ? ' ⚠' : ''}</dd>
      </dl>
      <div className="field">
        <span>Universe / Start address</span>
        <div className="pair">
          <NumInput aria-label="Universe" min="1" max="64" presets={[1, 2, 3, 4, 5, 6, 7, 8]} value={r.u} onChange={(e) => { const v = parseInt(e.target.value, 10); if (v >= 1 && v <= 64) lxApi.setAddr(f.key, { u: v, a: r.a || 1 }); }} />
          <span>/</span>
          <NumInput aria-label="Start address" min="1" max="512" presets={[1, 101, 201, 301, 401]} value={r.a || ''} onChange={(e) => { const v = parseInt(e.target.value, 10); if (v >= 1 && v <= 512) lxApi.setAddr(f.key, { u: r.u, a: v }); }} />
        </div>
        {r.manual && <button className="linkbtn" onClick={() => lxApi.clearAddr(f.key)}>Back to automatic address</button>}
      </div>
      <div className="row2">
        <button className="btn" onClick={() => lxApi.rotateFixture(f.key)}>Rotate 90°</button>
        <button className="btn danger" onClick={() => { lxApi.unplace(f.key); onSelect(null); }}>Remove from plot</button>
      </div>
      <p className="muted small">Drag it onto a truss line: it snaps on and takes the truss name.</p>
    </div>
  );
}

function TrussProps({ project, id, fixtures, onSelect, lxApi }) {
  const t = project.lx.trusses.find((x) => x.id === id);
  if (!t) return null;
  const on = fixtures.filter((f) => f.placed && f.placed.pos === t.name);
  return (
    <div className="panel-body">
      <div className="badge-row"><span className="badge">{t.dir === 'h' ? 'TRUSS' : 'BOOM / VERTICAL'}</span></div>
      <label className="field">Name<input value={t.name} onChange={(e) => lxApi.setTruss(t.id, { name: e.target.value })} /></label>
      <label className="field">Length (m)<NumInput min="0.5" step="0.5" value={t.len} onChange={(e) => { const n = num(e.target.value); if (n && n >= 0.5) lxApi.setTruss(t.id, { len: n }); }} /></label>
      <label className="field">Trim height (m)<NumInput aria-label="Trim height" min="0" max="30" step="0.1" presets={[4, 5, 6, 7, 8, 10, 12]} value={t.trim ?? 6} onChange={(e) => { const n = num(e.target.value); if (n !== null) lxApi.setTruss(t.id, { trim: n }); }} /></label>
      <div className="field"><span>Position X / Y (m)</span>
        <div className="pair">
          <NumInput aria-label="X" step="0.1" value={t.x} onChange={(e) => { const n = num(e.target.value); if (n !== null) lxApi.setTruss(t.id, { x: n }); }} />
          <span>/</span>
          <NumInput aria-label="Y" step="0.1" value={t.y} onChange={(e) => { const n = num(e.target.value); if (n !== null) lxApi.setTruss(t.id, { y: n }); }} />
        </div>
      </div>
      <div className="row2">
        <button className="btn" onClick={() => lxApi.setTruss(t.id, { dir: t.dir === 'h' ? 'v' : 'h' })}>Rotate 90°</button>
        <button className="btn danger" onClick={() => { lxApi.removeTruss(t.id); onSelect(null); }}>Delete</button>
      </div>
      <div className="section-title">ON THIS TRUSS ({on.length})</div>
      <div className="chips">{on.map((f) => <button key={f.key} className="chip mono" onClick={() => onSelect({ kind: 'fixture', id: f.key })}>{f.name}</button>)}</div>
      {on.length > 1 && <button className="btn" onClick={() => lxApi.spread(t.id)}>Spread evenly</button>}
    </div>
  );
}

function ItemProps({ project, change, id, onSelect }) {
  const it = project.items.find((i) => i.id === id);
  if (!it) return null;
  const setItem = (patch) => change((p) => ({ ...p, items: p.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  const t = itemType(it.type);
  const resizable = ['area', 'rect', 'text', 'door'].includes(t.shape) && it.type !== 'pillar' && it.type !== 'power3p';
  const b = itemBox(it);
  return (
    <div className="panel-body">
      <div className="badge-row"><span className="badge">{t.label.toUpperCase()}</span></div>
      <label className="field">{t.shape === 'text' ? 'Text' : 'Name (optional)'}<input value={it.name || ''} placeholder={t.label} onChange={(e) => setItem({ name: e.target.value })} /></label>
      {resizable && (
        <div className="field"><span>Size (m)</span>
          <div className="pair">
            <NumInput aria-label="Width" min="0.2" step="0.1" value={it.w} onChange={(e) => { const n = num(e.target.value); if (n && n > 0) setItem({ w: n }); }} />
            <span>×</span>
            <NumInput aria-label="Depth" min="0.2" step="0.1" value={it.h} onChange={(e) => { const n = num(e.target.value); if (n && n > 0) setItem({ h: n }); }} />
          </div>
        </div>
      )}
      <div className="field"><span>Position X / Y (m)</span>
        <div className="pair">
          <NumInput aria-label="X" step="0.1" value={it.x} onChange={(e) => { const n = num(e.target.value); if (n !== null) setItem({ x: n }); }} />
          <span>/</span>
          <NumInput aria-label="Y" step="0.1" value={it.y} onChange={(e) => { const n = num(e.target.value); if (n !== null) setItem({ y: n }); }} />
        </div>
      </div>
      <div className="field"><span>Rotation</span>
        <div className="pair"><span className="mono">{it.rot}°</span><button className="btn small" onClick={() => setItem({ rot: (it.rot + 90) % 360 })}>Rotate 90°</button></div>
      </div>
      <p className="muted">Footprint {b.w} × {b.h} m</p>
      <div className="row2">
        <button className="btn" onClick={() => { const copy = { ...it, id: 'i_' + Math.random().toString(36).slice(2, 9), x: it.x + 1, y: it.y + 1 }; change((p) => ({ ...p, items: [...p.items, copy] })); onSelect({ kind: 'item', id: copy.id }); }}>Duplicate</button>
        <button className="btn danger" onClick={() => { change((p) => ({ ...p, items: p.items.filter((i) => i.id !== id) })); onSelect(null); }}>Delete</button>
      </div>
      <p className="muted small">Tip: Delete key removes it, Ctrl+Z undoes.</p>
    </div>
  );
}

function ProjectProps({ project, change, seating, fixtures, soundLib, ledLib }) {
  const ledSpecs = project.led.walls.map((w) => wallSpec(w, ledLib));
  const spk = project.sound.items.filter((i) => i.kind === 'speaker');
  const sw = spk.reduce((t, x) => t + (Number(soundLib.find((l) => l.id === x.libId)?.weight) || 0), 0);
  const sp = spk.reduce((t, x) => t + (Number(soundLib.find((l) => l.id === x.libId)?.power) || 0), 0) + project.sound.items.filter((i) => i.kind === 'amp').reduce((t, a) => t + (Number(a.power) || 0), 0);
  const info = project.info;
  const setInfo = (k) => (e) => change((p) => ({ ...p, info: { ...p.info, [k]: e.target.value } }));
  const v = project.venue;
  return (
    <div className="panel-body">
      <div className="section-title">PROJECT</div>
      <label className="field">Event<input value={info.event} onChange={setInfo('event')} /></label>
      <label className="field">Venue name<input value={info.venue} onChange={setInfo('venue')} /></label>
      <div className="row2">
        <label className="field">Date<input type="date" value={info.date} onChange={setInfo('date')} /></label>
        <label className="field">Revision<input value={info.revision} onChange={setInfo('revision')} /></label>
      </div>
      <label className="field">Designer / plotter<input value={info.designer} onChange={setInfo('designer')} /></label>
      <div className="section-title">SUMMARY</div>
      <dl className="summary">
        <dt>Room</dt><dd>{v.width} × {v.length} m{v.shape === 'L' ? ' (L)' : ''}</dd>
        <dt>Floor area</dt><dd>{Math.round(roomArea(v)).toLocaleString()} m²</dd>
        <dt>Stage</dt><dd>{v.stage.w ? `${v.stage.w} × ${v.stage.d} m` : 'None'}</dd>
        <dt>Seating</dt><dd>{SEATING.find((s) => s.id === v.seating)?.label}</dd>
        <dt>Pax</dt><dd>{info.pax}{seating.capacity ? ` (fits ~${seating.capacity})` : ''}</dd>
        <dt>LX fixtures</dt><dd>{fixtures.length} ({fixtures.filter((f) => f.placed).length} on plot)</dd>
        <dt>LX weight / power</dt><dd>{Math.round(fixtures.reduce((s, f) => s + f.weight, 0))} kg · {(fixtures.reduce((s, f) => s + f.power, 0) / 1000).toFixed(1)} kW</dd>
        <dt>Sound items</dt><dd>{project.sound.items.length} ({spk.length} speakers)</dd>
        <dt>Sound weight / power</dt><dd>{Math.round(sw)} kg · {(sp / 1000).toFixed(1)} kW</dd>
        <dt>LED walls / screens</dt><dd>{project.led.walls.length} / {project.led.screens.length}</dd>
        <dt>LED weight / power</dt><dd>{Math.round(ledSpecs.reduce((t, x) => t + x.weight, 0))} kg · {(ledSpecs.reduce((t, x) => t + x.power, 0) / 1000).toFixed(1)} kW</dd>
      </dl>
      <p className="muted small">Click anything on the plan to edit it here.</p>
    </div>
  );
}

function SoundItemProps({ project, id, soundLib, delays, soundApi, onSelect }) {
  const it = project.sound.items.find((i) => i.id === id);
  if (!it) return null;
  const set = (patch) => soundApi.set(id, patch);
  const l = it.kind === 'speaker' ? soundLib.find((x) => x.id === it.libId) : null;
  const dl = delays[id];
  const kindLabel = it.kind === 'speaker' ? (l?.type || 'Speaker') : SOUND_KINDS.find((k) => k.id === it.kind)?.label;
  return (
    <div className="panel-body">
      <div className="badge-row"><span className="badge" style={{ background: '#0E9384' }}>{kindLabel.toUpperCase()}</span></div>
      <div className="pair">{it.kind === 'speaker' ? <SpeakerIcon type={l?.type} size={30} /> : <KindIcon kind={it.kind} size={30} />}<b>{l ? `${l.brand} ${l.model}` : kindLabel}</b></div>
      <label className="field">{it.kind === 'mic' ? 'Name / user' : 'Name'}<input value={it.name || ''} placeholder={it.kind === 'mic' ? 'e.g. MC, Speaker 1' : 'e.g. PA L'} onChange={(e) => set({ name: e.target.value })} /></label>

      {it.kind === 'speaker' && (
        <>
          <div className="row2">
            <label className="field">Mounting<select value={it.mount || 'ground'} onChange={(e) => set({ mount: e.target.value })}><option value="flown">Flown</option><option value="ground">Ground</option><option value="stand">Stand</option></select></label>
            <label className="field">Height (m)<NumInput min="0" step="0.1" value={it.height ?? ''} onChange={(e) => set({ height: e.target.value === '' ? '' : Number(e.target.value) })} /></label>
          </div>
          <div className="field"><span>Aim angle (0° = towards audience)</span>
            <div className="pair">
              <button className="btn small" onClick={() => set({ rot: ((it.rot || 0) + 15 + 540) % 360 - 180 })}>⟲ 15°</button>
              <NumInput aria-label="Aim angle" step="5" value={it.rot || 0} onChange={(e) => { const n = parseFloat(e.target.value); if (Number.isFinite(n)) set({ rot: n }); }} />
              <button className="btn small" onClick={() => set({ rot: ((it.rot || 0) - 15 + 540) % 360 - 180 })}>15° ⟳</button>
            </div>
          </div>
          {l && <dl className="summary"><dt>Coverage</dt><dd>{l.coverageH}° × {l.coverageV}°</dd><dt>Max SPL</dt><dd>{l.maxSpl} dB</dd><dt>Throw</dt><dd>{l.throw} m (≈{splAt(Number(l.maxSpl), Number(l.throw))} dB)</dd></dl>}
          {dl !== undefined && (
            <div className={dl ? 'coverbox' : 'coverbox warnbox'}>
              {dl ? <><b>Delay time: {dl.ms} ms</b><span className="muted small">{dl.metres} m from the nearest main PA (sound travels 343 m/s, about 2.9 ms per metre)</span></> : <span>Place a main PA (line array or point source top) to work out the delay.</span>}
            </div>
          )}
        </>
      )}
      {it.kind === 'mic' && <label className="field">Mic type<select value={it.micType || 'Wired'} onChange={(e) => set({ micType: e.target.value })}>{MIC_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>}
      {it.kind === 'console' && <div className="row2"><label className="field">Brand<input value={it.brand || ''} onChange={(e) => set({ brand: e.target.value })} placeholder="e.g. Midas" /></label><label className="field">Model<input value={it.model || ''} onChange={(e) => set({ model: e.target.value })} placeholder="e.g. M32" /></label></div>}
      {it.kind === 'stagebox' && <label className="field">Channels (in / out)<input value={it.channels || ''} onChange={(e) => set({ channels: e.target.value })} placeholder="e.g. 32 / 16" /></label>}
      {it.kind === 'amp' && <div className="row2"><label className="field">Power (W)<NumInput min="0" value={it.power ?? ''} onChange={(e) => set({ power: e.target.value })} /></label><label className="field">Weight (kg)<NumInput min="0" value={it.weight ?? ''} onChange={(e) => set({ weight: e.target.value })} /></label></div>}

      <div className="row2">
        <button className="btn" onClick={() => onSelect({ kind: 'sitem', id: soundApi.duplicate(id) })}>Duplicate</button>
        <button className="btn danger" onClick={() => { soundApi.remove(id); onSelect(null); }}>Delete</button>
      </div>
    </div>
  );
}

function CableProps({ project, id, soundApi, onSelect }) {
  const c = project.sound.cables.find((x) => x.id === id);
  if (!c) return null;
  return (
    <div className="panel-body">
      <div className="badge-row"><span className="badge" style={{ background: '#DC6803' }}>CABLE RUN</span></div>
      <label className="field">Name<input value={c.name} onChange={(e) => soundApi.setCable(id, { name: e.target.value })} placeholder="e.g. Multicore FOH → stage" /></label>
      <dl className="summary"><dt>Length on plan</dt><dd><b>{c.len} m</b></dd><dt>Points</dt><dd>{c.points.length}</dd></dl>
      <p className="muted small">Add extra for rises, drops and loops when choosing the cable.</p>
      <button className="btn danger" onClick={() => { soundApi.removeCable(id); onSelect(null); }}>Delete cable</button>
    </div>
  );
}

function WallProps({ project, id, ledLib, ledApi, onSelect }) {
  const w = project.led.walls.find((x) => x.id === id);
  if (!w) return null;
  const set = (patch) => ledApi.setWall(id, patch);
  const s = wallSpec(w, ledLib);
  const int = (v, min, max) => { const n = parseInt(v, 10); return n >= min && n <= max ? n : null; };
  return (
    <div className="panel-body">
      <div className="badge-row"><span className="badge" style={{ background: '#7A5AF8' }}>LED WALL</span></div>
      <label className="field">Name<input value={w.name} onChange={(e) => set({ name: e.target.value })} /></label>
      <label className="field">Main panel<select value={w.libId || ''} onChange={(e) => set({ libId: e.target.value })}>{ledLib.map((l) => <option key={l.id} value={l.id}>{l.brand} {l.model} · {l.panelW}×{l.panelH}</option>)}</select></label>
      <div className="field"><span>Columns × rows</span>
        <div className="pair">
          <NumInput aria-label="Columns" min="1" max="200" value={w.cols} onChange={(e) => { const n = int(e.target.value, 1, 200); if (n) set({ cols: n }); }} />
          <span>×</span>
          <NumInput aria-label="Rows" min="1" max="100" value={w.rows} onChange={(e) => { const n = int(e.target.value, 1, 100); if (n) set({ rows: n }); }} />
        </div>
      </div>
      <div className="field"><span>Strips of another panel</span>
        {(w.strips || []).map((st, i) => (
          <div key={i} className="pair">
            <select aria-label="Strip side" value={st.side} onChange={(e) => set({ strips: w.strips.map((x, j) => (j === i ? { ...x, side: e.target.value } : x)) })}>{STRIP_SIDES.map((sd) => <option key={sd.id} value={sd.id}>{sd.label}</option>)}</select>
            <select aria-label="Strip panel" value={st.libId} onChange={(e) => set({ strips: w.strips.map((x, j) => (j === i ? { ...x, libId: e.target.value } : x)) })}>{ledLib.map((l) => <option key={l.id} value={l.id}>{l.panelW}×{l.panelH}</option>)}</select>
            <button className="btn small danger" aria-label="Remove strip" onClick={() => set({ strips: w.strips.filter((_, j) => j !== i) })}>×</button>
          </div>
        ))}
        <button className="btn small" onClick={() => set({ strips: [...(w.strips || []), { side: 'left', libId: (ledLib.find((l) => l.id !== w.libId && l.panelW === 500 && l.panelH === 500) || ledLib.find((l) => l.id !== w.libId) || ledLib[0]).id }] })}>+ Add strip</button>
      </div>
      <div className="row2">
        <label className="field">Curve (°)<NumInput min="0" max="180" step="5" value={w.curve || 0} onChange={(e) => { const n = parseFloat(e.target.value); if (n >= 0 && n <= 180) set({ curve: n }); }} /></label>
        <label className="field">Mounting<select value={w.mount || 'ground'} onChange={(e) => set({ mount: e.target.value })}><option value="ground">Ground stack</option><option value="flown">Flown</option></select></label>
      </div>
      <div className="front-box"><WallFront wall={w} library={ledLib} showContent={project.led.showLed} content={project.led.content} /></div>
      <dl className="summary">
        <dt>Size</dt><dd><b>{s.widthM} × {s.heightM} m</b></dd>
        <dt>Resolution</dt><dd><b>{s.pxW} × {s.pxH} px</b></dd>
        {s.panels.map((p) => <Fragment key={p.lib.id}><dt>{p.lib.panelW}×{p.lib.panelH} panels</dt><dd>{p.count}</dd></Fragment>)}
        <dt>Weight</dt><dd>{s.weight ? Math.round(s.weight) + ' kg' : 'not set'}</dd>
        <dt>Power (max)</dt><dd>{s.power ? (s.power / 1000).toFixed(1) + ' kW' : 'not set'}</dd>
      </dl>
      {s.warnings.map((t, i) => <p key={i} className="error small">⚠ {t}</p>)}
      <div className="row2">
        <button className="btn" onClick={() => set({ rot: ((w.rot || 0) + 90) % 360 })}>Rotate 90°</button>
        <button className="btn" onClick={() => onSelect({ kind: 'wall', id: ledApi.duplicateWall(id) })}>Duplicate</button>
      </div>
      <button className="btn danger" onClick={() => { ledApi.removeWall(id); onSelect(null); }}>Delete wall</button>
    </div>
  );
}

function ScreenProps({ project, id, ledApi, onSelect }) {
  const t = project.led.screens.find((x) => x.id === id);
  if (!t) return null;
  const set = (patch) => ledApi.setScreen(id, patch);
  return (
    <div className="panel-body">
      <div className="badge-row"><span className="badge" style={{ background: '#7A5AF8' }}>SCREEN</span></div>
      <label className="field">Name<input value={t.name} onChange={(e) => set({ name: e.target.value })} /></label>
      <div className="row2">
        <label className="field">Size (inch)<NumInput min="10" max="150" value={t.size} onChange={(e) => { const n = parseFloat(e.target.value); if (n > 0) set({ size: n }); }} /></label>
        <label className="field">Width<input value={`${tvWidth(t.size)} m`} readOnly /></label>
      </div>
      <label className="field">Use<select value={t.use} onChange={(e) => set({ use: e.target.value })}>{TV_USES.map((u) => <option key={u}>{u}</option>)}</select></label>
      <label className="field">Mounting<select value={t.mount} onChange={(e) => set({ mount: e.target.value })}>{TV_MOUNTS.map((m) => <option key={m}>{m}</option>)}</select></label>
      <div className="row2">
        <button className="btn" onClick={() => set({ rot: ((t.rot || 0) + 90) % 360 })}>Rotate 90°</button>
        <button className="btn danger" onClick={() => { ledApi.removeScreen(id); onSelect(null); }}>Delete</button>
      </div>
    </div>
  );
}
