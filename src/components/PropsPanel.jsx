// Right panel: details of the selected thing (building item, truss or fixture),
// or the project info and venue summary when nothing is selected.
import { DateField, RevField } from './InfoFields.jsx';
import { onTruss } from '../model/truss.js';
import { trussLoad } from '../model/tidy.js';
import { loads, loadText } from '../model/loads.js';
import { Fragment } from 'react';
import { itemType, itemOpt, itemHeight, itemBox, movesWithStage } from '../model/items.js';
import { roomArea, SEATING, stageRect, faceRot, stageFocus } from '../model/project.js';
import { rangeLabel } from '../model/lx.js';
import { FixtureIcon } from './FixtureIcon.jsx';
import { SpeakerIcon, KindIcon } from './SoundIcon.jsx';
import { MIC_TYPES, SOUND_KINDS, splAt } from '../model/sound.js';
import { wallSpec, STRIP_SIDES, TV_USES, TV_MOUNTS, tvWidth, tvMountFor } from '../model/led.js';
import { WallFront } from './LedViews.jsx';
import NumInput from './NumInput.jsx';
import { numbersOf } from '../model/transform.js';
import { CABLE_TYPES, cableColor, utilType } from '../model/util.js';

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };

export default function PropsPanel(props) {
  const { project, change, sel, onSelect, seating, fixtures, patch, lxApi, soundLib = [], delays = {}, soundApi, ledLib = [], ledApi, onSet, numOpts, duplicate, tablesApi } = props;
  const place = (skip) => (sel && onSet ? <PlaceFields project={project} target={sel} onSet={onSet} numOpts={numOpts || { ledLib, soundLib, fixtures }} skip={skip} /> : null);
  if (sel?.kind === 'uitem') return <UtilProps project={project} change={change} id={sel.id} place={place()} duplicate={() => duplicate(sel)} onSelect={onSelect} />;
  if (sel?.kind === 'stage') return <StageProps place={place()} onSelect={onSelect} change={change} runway={sel.id === 'runway'} />;
  if (sel?.kind === 'table') return <TableProps project={project} id={sel.id} place={place()} duplicate={() => duplicate(sel)} onDelete={() => { change((p) => ({ ...p, tables: { ...p.tables, list: p.tables.list.filter((u) => u.id !== sel.id) } })); onSelect(null); }} tablesApi={tablesApi} />;
  if (sel?.kind === 'wall') return <WallProps project={project} id={sel.id} ledLib={ledLib} ledApi={ledApi} onSelect={onSelect} place={place()} />;
  if (sel?.kind === 'screen') return <ScreenProps project={project} id={sel.id} ledApi={ledApi} onSelect={onSelect} place={place(['w'])} />;
  if (sel?.kind === 'sitem') return <SoundItemProps project={project} id={sel.id} soundLib={soundLib} delays={delays} soundApi={soundApi} onSelect={onSelect} place={place(['rot'])} />;
  if (sel?.kind === 'cable') return <CableProps project={project} id={sel.id} soundApi={soundApi} onSelect={onSelect} />;
  if (sel?.kind === 'item') return <ItemProps project={project} change={change} id={sel.id} onSelect={onSelect} place={place()} />;
  if (sel?.kind === 'truss') return <TrussProps project={project} id={sel.id} fixtures={fixtures} onSelect={onSelect} lxApi={lxApi} place={place()} />;
  if (sel?.kind === 'fixture') return <FixtureProps fixture={fixtures.find((f) => f.key === sel.id)} patch={patch} lxApi={lxApi} onSelect={onSelect} place={place()} />;
  return <ProjectProps project={project} change={change} seating={seating} fixtures={fixtures} soundLib={soundLib} ledLib={ledLib} />;
}

function FixtureProps({ fixture: f, patch, lxApi, onSelect, place }) {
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
      {place}
      <div className="row2">
        <button className="btn" onClick={() => lxApi.rotateFixture(f.key)}>Rotate 90°</button>
        <button className="btn danger" onClick={() => { lxApi.unplace(f.key); onSelect(null); }}>Remove from plot</button>
      </div>
      <p className="muted small">Drag it onto a truss line: it snaps on and takes the truss name.</p>
    </div>
  );
}

function TrussProps({ project, id, fixtures, onSelect, lxApi, place }) {
  const t = project.lx.trusses.find((x) => x.id === id);
  if (!t) return null;
  const on = fixtures.filter((f) => f.placed && onTruss(f.placed, t));
  const load = trussLoad(t, fixtures), twin = project.lx.trusses.some((x) => x.id !== t.id && x.name === t.name);
  return (
    <div className="panel-body">
      <div className="badge-row"><span className="badge">{{ tower: 'TOWER', circle: 'CIRCLE TRUSS', goalpost: 'GOALPOST' }[t.kind] || 'TRUSS'}</span></div>
      <label className="field">Name<input value={t.name} onChange={(e) => lxApi.setTruss(t.id, { name: e.target.value })} /></label>
      {twin && <p className="hint small">Another truss has this name too. Give each its own, so the crew can tell them apart.</p>}
      {place}
      <div className="row2">
        {(!t.kind || t.kind === 'straight' || t.kind === 'goalpost') && <button className="btn" onClick={() => { const a = (((t.angle ?? (t.dir === 'v' ? 90 : 0)) + 90) % 360); lxApi.setTruss(t.id, { angle: a, dir: a % 180 === 90 ? 'v' : 'h' }); }}>Rotate 90°</button>}
        <button className="btn danger" onClick={() => { lxApi.removeTruss(t.id); onSelect(null); }}>Delete</button>
      </div>
      <div className="section-title">LOAD</div>
      <label className="field">Limit (kg, from the truss data sheet)<NumInput aria-label="Load limit" min="1" value={t.limit || ''} placeholder="not filled in" onChange={(e) => { const n = parseFloat(e.target.value); if (n > 0) lxApi.setTruss(t.id, { limit: n }); }} /></label>
      <div className={'truss-load' + (load.over ? ' over' : '')}>
        <span>Lights: <b>{load.n && load.missing === load.n ? 'weight not filled in' : `${load.kg} kg`}</b>{load.limit && load.missing < load.n ? ` of ${load.limit} kg` : ''}</span>
        {load.limit > 0 && <i className="bar"><i style={{ width: `${Math.min(100, (load.kg / load.limit) * 100)}%` }} /></i>}
        {load.over && <b>⚠ Too heavy by {Math.round((load.kg - load.limit) * 10) / 10} kg</b>}
        {load.missing > 0 && load.missing < load.n && <small>{load.missing} light{load.missing > 1 ? 's have' : ' has'} no weight filled in, so the real load is higher.</small>}
      </div>
      <div className="section-title">ON THIS TRUSS ({on.length})</div>
      <div className="chips">{on.map((f) => <button key={f.key} className="chip mono" onClick={() => onSelect({ kind: 'fixture', id: f.key })}>{f.name}</button>)}</div>
      {on.length > 1 && <button className="btn" onClick={() => lxApi.spread(t.id)}>Spread evenly</button>}
    </div>
  );
}

function ItemProps({ project, change, id, onSelect, place }) {
  const it = project.items.find((i) => i.id === id);
  if (!it) return null;
  const setItem = (patch) => change((p) => ({ ...p, items: p.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  const t = itemType(it.type);
  const b = itemBox(it);
  return (
    <div className="panel-body">
      <div className="badge-row"><span className="badge">{t.label.toUpperCase()}</span></div>
      <label className="field">{t.shape === 'text' ? 'Text' : 'Name (optional)'}<input value={it.name || ''} placeholder={t.label} onChange={(e) => setItem({ name: e.target.value })} /></label>
      {it.type === 'door' && <button className="btn primary" onClick={() => setItem({ open: !it.open })}>{it.open ? 'Close door' : 'Open door'}</button>}
      {t.face && <button className="btn small" onClick={() => { const f = stageFocus(project.venue); setItem({ rot: faceRot(it.x, it.y, f.x, f.y, t.face === 'operator') }); }} title="Turn it to face the stage">↻ Face the stage</button>}
      {(t.opts || []).map((o) => <label key={o.key} className="field">{o.label}<select value={String(itemOpt(it, o.key))} onChange={(e) => { const c = o.choices.find(([v]) => String(v) === e.target.value); setItem({ [o.key]: c ? c[0] : e.target.value }); }}>{o.choices.map(([v, l]) => <option key={v} value={String(v)}>{l}</option>)}</select></label>)}
      {t.heights && <label className="field">Height<select value={String(t.heights.find(([v]) => Math.abs(v - itemHeight(it)) < 0.01)?.[0] ?? '')} onChange={(e) => setItem({ height: Math.round(Number(e.target.value) * 1000) / 1000 })}>{!t.heights.some(([v]) => Math.abs(v - itemHeight(it)) < 0.01) && <option value="">{itemHeight(it)} m (custom)</option>}{t.heights.map(([v, l]) => <option key={v} value={String(v)}>{l}</option>)}</select></label>}
      {t.tilt && <div className="field"><span>Tilt (tip it on its side)</span><div className="pair">{[0, 15, 45, 90].map((a) => <button key={a} className={'btn small' + ((Number(it.tilt) || 0) === a ? ' primary' : '')} onClick={() => setItem({ tilt: a })}>{a}°</button>)}</div></div>}
      {place}
      <p className="muted">Footprint {b.w} × {b.h} m</p>
      <button className="btn" onClick={() => setItem({ rot: ((it.rot || 0) + 90) % 360 })}>Rotate 90°</button>
      <div className="row2">
        <button className="btn" onClick={() => { const copy = { ...it, id: 'i_' + Math.random().toString(36).slice(2, 9), x: it.x + 1, y: it.y + 1 }; change((p) => ({ ...p, items: [...p.items, copy] })); onSelect({ kind: 'item', id: copy.id }); }}>Duplicate</button>
        <button className="btn danger" onClick={() => { change((p) => ({ ...p, items: p.items.filter((i) => i.id !== id) })); onSelect(null); }}>Delete</button>
      </div>
      <p className="muted small">Tip: Delete key removes it, Ctrl+Z undoes.</p>
    </div>
  );
}

function ProjectProps({ project, change, seating, fixtures, soundLib, ledLib }) {
  const ld = loads(project, { fixtures, soundLib, ledLib });
  const spk = project.sound.items.filter((i) => i.kind === 'speaker');
  const info = project.info;
  const setInfo = (k) => (e) => change((p) => ({ ...p, info: { ...p.info, [k]: e.target.value } }));
  const v = project.venue;
  return (
    <div className="panel-body">
      <div className="section-title">PROJECT</div>
      <label className="field">Event<input value={info.event} onChange={setInfo('event')} /></label>
      <label className="field">Venue name<input value={info.venue} onChange={setInfo('venue')} /></label>
      <div className="row2">
        <DateField value={info.date} onChange={(d) => setInfo('date')({ target: { value: d } })} />
        <RevField value={info.revision} onChange={(r) => setInfo('revision')({ target: { value: r } })} />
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
        <dt>LX weight / power</dt><dd>{loadText(ld.lx)}</dd>
        <dt>Sound items</dt><dd>{project.sound.items.length} ({spk.length} speakers)</dd>
        <dt>Sound weight / power</dt><dd>{loadText(ld.sound)}</dd>
        <dt>LED walls / screens</dt><dd>{project.led.walls.length} / {project.led.screens.length}</dd>
        <dt>LED weight / power</dt><dd>{loadText(ld.led)}</dd>
      </dl>
      <p className="muted small">Click anything on the plan to edit it here.</p>
    </div>
  );
}

function SoundItemProps({ project, id, soundLib, delays, soundApi, onSelect, place }) {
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
          <label className="field">Mounting<select value={it.mount || 'ground'} onChange={(e) => set({ mount: e.target.value })}><option value="flown">Flown</option><option value="ground">Ground</option><option value="sub">On a sub (pole)</option><option value="stand">Stand</option></select></label>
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
      {it.kind === 'console' && <button className="btn small" onClick={() => { const f = stageFocus(project.venue); set({ rot: faceRot(it.x, it.y, f.x, f.y, true, -1) }); }} title="Turn so the engineer looks at the stage">↻ Face the stage</button>}
      {it.kind === 'console' && <label className="field">Mixer<select value={['M32', 'X32', 'WING'].includes(it.model) ? it.model : it.model ? 'other' : 'M32'} onChange={(e) => { const m = e.target.value; set(m === 'other' ? { model: 'Other', brand: '' } : { model: m, brand: m === 'M32' ? 'Midas' : 'Behringer' }); }}>
        <option value="M32">Midas M32</option><option value="X32">Behringer X32</option><option value="WING">Behringer WING</option><option value="other">Other…</option>
      </select></label>}
      {it.kind === 'console' && it.model && !['M32', 'X32', 'WING'].includes(it.model) && <div className="row2"><label className="field">Brand<input value={it.brand || ''} onChange={(e) => set({ brand: e.target.value })} placeholder="e.g. Yamaha" /></label><label className="field">Model<input value={it.model === 'Other' ? '' : it.model} onChange={(e) => set({ model: e.target.value || 'Other' })} placeholder="e.g. CL5" /></label></div>}
      {it.kind === 'stagebox' && <label className="field">Channels (in / out)<input value={it.channels || ''} onChange={(e) => set({ channels: e.target.value })} placeholder="e.g. 32 / 16" /></label>}
      {it.kind === 'amp' && <div className="row2"><label className="field">Power (W)<NumInput min="0" value={it.power ?? ''} onChange={(e) => set({ power: e.target.value })} /></label><label className="field">Weight (kg)<NumInput min="0" value={it.weight ?? ''} onChange={(e) => set({ weight: e.target.value })} /></label></div>}

      {place}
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
      <div className="badge-row"><span className="badge" style={{ background: cableColor(c.type) }}>CABLE RUN</span></div>
      <label className="field">Name<input value={c.name} onChange={(e) => soundApi.setCable(id, { name: e.target.value })} placeholder="e.g. Multicore FOH → stage" /></label>
      <label className="field">Type<select value={c.type || 'audio'} onChange={(e) => soundApi.setCable(id, { type: e.target.value })}>{CABLE_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <dl className="summary"><dt>Length on plan</dt><dd><b>{c.len} m</b></dd><dt>Points</dt><dd>{c.points.length}</dd></dl>
      <p className="muted small">Add extra for rises, drops and loops when choosing the cable.</p>
      <button className="btn danger" onClick={() => { soundApi.removeCable(id); onSelect(null); }}>Delete cable</button>
    </div>
  );
}

function WallProps({ project, id, ledLib, ledApi, onSelect, place }) {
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
      <div className="field"><span>Brightness <b>{w.bright ?? 80}%</b> <span className="muted small">(also how much it lights the room in SHOW LIGHT)</span></span><input type="range" min="10" max="100" step="5" aria-label="LED brightness" value={w.bright ?? 80} onChange={(e) => set({ bright: Number(e.target.value) })} /></div>
      <label className="field">Frame<select value={w.frame || 'none'} onChange={(e) => set({ frame: e.target.value })}><option value="none">No frame</option><option value="ground">Ground stack frame (truss can sit on top)</option><option value="flying">Flying bar + chain hoists</option></select></label>
      {place}
      <div className="front-box"><WallFront wall={w} library={ledLib} showContent={project.led.showLed} content={project.led.content} video={project.led.video ? props.ledVideo : null} testPattern={!!project.led.testPattern} /></div>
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

function ScreenProps({ project, id, ledApi, onSelect, place }) {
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
      <button className="btn small" onClick={() => { const f = stageFocus(project.venue); set({ rot: faceRot(t.x, t.y, f.x, f.y) }); }} title="Turn the screen to face the middle of the stage">↻ Face the stage</button>
      <label className="field">Use<select value={t.use} onChange={(e) => set({ use: e.target.value, mount: tvMountFor(e.target.value) })}>{TV_USES.map((u) => <option key={u}>{u}</option>)}</select></label>
      <label className="field">Stand<select value={t.mount} onChange={(e) => set({ mount: e.target.value })}>{TV_MOUNTS.map((m) => <option key={m}>{m}</option>)}</select></label>
      <label className="check"><input type="checkbox" checked={t.pattern === true || (t.pattern === undefined && !project.led.content)} onChange={(e) => set({ pattern: e.target.checked })} /> Show test pattern on this screen</label>
      {place}
      <div className="row2">
        <button className="btn" onClick={() => set({ rot: ((t.rot || 0) + 90) % 360 })}>Rotate 90°</button>
        <button className="btn danger" onClick={() => { ledApi.removeScreen(id); onSelect(null); }}>Delete</button>
      </div>
    </div>
  );
}

// Exact position, height, rotation and size for any item (the same numbers the 3D tools change).
const ROT_PRESETS = { 90: [0, 90, 180, 270], 15: [0, 45, 90, 135, 180, 225, 270, 315], 5: [-90, -45, -30, -15, 0, 15, 30, 45, 90] };
function PlaceFields({ project, target, onSet, numOpts, skip = [] }) {
  const n = numbersOf(project, target, numOpts);
  if (!n) return null;
  const L = n.labels || {};
  const has = (k) => n[k] !== undefined && !skip.includes(k);
  const set = (k) => (e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) onSet(target, { [k]: v }); };
  const fmt = (v) => Math.round(v * 100) / 100;
  return (
    <div className="place-box" aria-label="Position and size">
      <div className="section-title">POSITION & SIZE</div>
      {has('x') && (
        <div className="field"><span>{L.x ? `${L.x} / ${L.y}` : 'X / Y'} (m)</span>
          <div className="pair">
            <NumInput aria-label="X" step="0.1" value={fmt(n.x)} onChange={set('x')} />
            <span>/</span>
            <NumInput aria-label="Y" step="0.1" value={fmt(n.y)} onChange={set('y')} />
          </div>
        </div>
      )}
      {has('elev') && <label className="field">{L.elev || 'Height'} (m)<NumInput aria-label={L.elev || 'Height'} min="0" step="0.1" value={fmt(n.elev)} onChange={set('elev')} presets={target.kind === 'truss' ? [4, 5, 6, 7, 8, 10, 12] : target.kind === 'stage' ? [0.4, 0.6, 0.8, 1, 1.2, 1.5] : undefined} /></label>}
      {n.hang !== undefined && n.hang !== null && <p className="muted small">Hangs at {fmt(n.hang)} m. Change the truss trim height to raise or lower it.</p>}
      {n.elevNote && <p className="muted small">{n.elevNote}</p>}
      {has('rot') && (
        <div className="field"><span>{L.rot || 'Rotation'} (°){n.rotStep === 90 ? ' · 90° steps' : ''}</span>
          <div className="pair">
            <button className="btn small" aria-label="Turn left" onClick={() => onSet(target, { rot: n.rot - n.rotStep })}>⟲</button>
            <NumInput aria-label={L.rot || 'Rotation'} step={n.rotStep} presets={ROT_PRESETS[n.rotStep]} value={n.rot} onChange={set('rot')} />
            <button className="btn small" aria-label="Turn right" onClick={() => onSet(target, { rot: n.rot + n.rotStep })}>⟳</button>
          </div>
        </div>
      )}
      {(has('w') || has('d')) && (
        <div className="field"><span>{has('d') ? `${L.w || 'Width'} × ${L.d || 'Depth'}` : L.w || 'Width'} (m){n.panels ? ' · whole panels' : ''}</span>
          <div className="pair">
            {has('w') && <NumInput aria-label={L.w || 'Width'} min={n.min.w} step={n.steps.w ? fmt(n.steps.w) : 0.1} value={fmt(n.w)} onChange={set('w')} />}
            {has('d') && <><span>×</span><NumInput aria-label={L.d || 'Depth'} min={n.min.d} step={n.steps.d || 0.1} value={fmt(n.d)} onChange={set('d')} /></>}
          </div>
        </div>
      )}
      {has('tall') && <label className="field">{L.tall || 'Height'} (m){n.panels ? ' · whole panels' : ''}<NumInput aria-label={`${L.tall || 'Height'} of the item`} min={n.min.tall} step={fmt(n.steps.tall || 0.1)} value={fmt(n.tall)} onChange={set('tall')} /></label>}
      {['runX', 'runW', 'runD'].filter(has).map((k) => <label key={k} className="field">{L[k]} (m)<NumInput aria-label={L[k]} min={n.min[k]} step={n.steps[k] || 0.1} value={fmt(n[k])} onChange={set(k)} /></label>)}
      {has('seats') && <label className="field">Seats<NumInput aria-label="Seats" min="0" max="30" presets={[6, 8, 10, 12]} value={n.seats} onChange={set('seats')} /></label>}
    </div>
  );
}

function StageProps({ place, onSelect, change, runway }) {
  const backToWall = () => change((p) => {
    const s = p.venue.stage || {}, d = p.venue.stage.x === undefined && p.venue.stage.y === undefined;
    if (d) return p;
    const W = p.venue.width, nx = (W - s.w) / 2, dx = nx - (s.x ?? nx), dy = 0 - (s.y ?? 0);
    const { x, y, ...rest } = s;
    return { ...p, venue: { ...p.venue, stage: rest }, items: p.items.map((i) => (movesWithStage(i) ? { ...i, x: Math.round((i.x + dx) * 10) / 10, y: Math.round((i.y + dy) * 10) / 10 } : i)) };
  });
  const addSideDrapes = () => change((p) => {
    const s = stageRect(p.venue); if (!s) return p;
    const r1 = (n) => Math.round(n * 100) / 100;
    const mk = (x, k) => ({ id: `i${Date.now().toString(36)}${k}`, type: 'drape', x: r1(x), y: r1(s.y + s.h / 2), w: r1(s.h), h: 0.1, rot: 90, height: 4, name: k ? 'Side drape SL' : 'Side drape SR' });
    return { ...p, items: [...p.items, mk(s.x - 0.4, 0), mk(s.x + s.w + 0.4, 1)] };
  });
  return (
    <div className="panel-body">
      <div className="badge-row"><span className="badge">{runway ? 'RUNWAY' : 'STAGE'}</span></div>
      {place}
      {runway
        ? <p className="muted small">Drag the runway left or right to slide it along the stage front. Slide 0 = centre.</p>
        : <>
            <p className="muted small">Drag the stage to move it anywhere in the room; its steps move with it. X / Y is its back-left corner. US is the back, DS the front by the audience, SL / SR are from the performer's view.</p>
            <button className="btn small" onClick={backToWall}>Put it back on the top wall, centred</button>
            <button className="btn small" onClick={addSideDrapes}>+ Side drapes (both sides of the stage)</button>
          </>}
      <button className="btn" onClick={() => onSelect(null)}>Done</button>
    </div>
  );
}

function TableProps({ project, id, place, duplicate, onDelete, tablesApi }) {
  const T = project.tables;
  const u = T && T.list.find((x) => x.id === id);
  if (!u) return null;
  const name = { round: 'ROUND TABLE', high: 'HIGH TABLE', chair: 'CHAIR', desk: 'DESK' }[T.kind] || 'TABLE';
  return (
    <div className="panel-body">
      <div className="badge-row"><span className="badge">{name}</span><span className="muted small" style={{ marginLeft: 8 }}>{T.list.length} in the room</span></div>
      {place}
      <div className="row2">
        <button className="btn" onClick={duplicate}>Duplicate</button>
        <button className="btn danger" onClick={onDelete}>Delete</button>
      </div>
      {tablesApi && <button className="btn small" onClick={tablesApi.add}>+ Add another table</button>}
      <p className="muted small">Tables are edited by hand, so Pax no longer moves them. Venue → Seating → "Back to automatic" puts the automatic layout back.</p>
    </div>
  );
}

function UtilProps({ project, change, id, place, duplicate, onSelect }) {
  const it = (project.util.items || []).find((i) => i.id === id);
  if (!it) return null;
  const T = utilType(it.type), f = T.fields || [];
  const set = (patch) => change((p) => ({ ...p, util: { ...p.util, items: p.util.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) } }));
  return (
    <div className="panel-body">
      <div className="badge-row"><span className="badge" style={{ background: T.color }}>{T.label.toUpperCase()}</span></div>
      <label className="field">Name<input value={it.name || ''} onChange={(e) => set({ name: e.target.value })} /></label>
      {f.includes('amps') && <label className="field">Rating (A)<NumInput aria-label="Amps" min="1" presets={[13, 16, 32, 63, 125, 200, 400]} value={it.amps ?? ''} onChange={(e) => set({ amps: Number(e.target.value) || '' })} /></label>}
      {f.includes('phase') && <label className="field">Phase<select value={it.phase || '3'} onChange={(e) => set({ phase: e.target.value })}><option value="1">Single phase</option><option value="3">Three phase</option></select></label>}
      {f.includes('kva') && <label className="field">Size (kVA)<NumInput aria-label="kVA" min="1" presets={[20, 45, 60, 100, 200, 500]} value={it.kva ?? ''} onChange={(e) => set({ kva: Number(e.target.value) || '' })} /></label>}
      {f.includes('kg') && <label className="field">Load (kg)<NumInput aria-label="Load in kg" min="0" presets={[250, 500, 1000, 2000]} value={it.kg ?? ''} onChange={(e) => set({ kg: Number(e.target.value) || 0 })} /></label>}
      <label className="field">Notes<input value={it.notes || ''} onChange={(e) => set({ notes: e.target.value })} placeholder="e.g. from hotel DB room B" /></label>
      {place}
      <div className="row2">
        <button className="btn" onClick={duplicate}>Duplicate</button>
        <button className="btn danger" onClick={() => { change((p) => ({ ...p, util: { ...p.util, items: p.util.items.filter((i) => i.id !== id) } })); onSelect(null); }}>Delete</button>
      </div>
    </div>
  );
}

// ---------- Many selected at once: change a setting once, it goes to all of them ----------
const NUM_LABEL = { rot: 'Rotation (°)', w: 'Width / length (m)', d: 'Depth (m)', h: 'Depth (m)', elev: 'Height (m)', z: 'Height (m)' };
/**
 * multi: the selected targets. api: { numbers(t), setNumber(field, value), setFields(kind, patch, filter), faceStage() }
 */
export function MultiEdit({ project, multi, api }) {
  const objs = multi.map((t) => ({ t, o: objOf(project, t) })).filter((x) => x.o);
  if (!objs.length) return null;
  // numbers every selected thing has (rotation, height…)
  const nums = multi.map((t) => api.numbers(t)).filter(Boolean);
  const common = nums.length === multi.length ? Object.keys(NUM_LABEL).filter((k) => nums.every((n) => typeof n[k] === 'number')) : [];
  const same = (k) => (nums.every((n) => n[k] === nums[0][k]) ? nums[0][k] : '');
  const items = objs.filter((x) => x.t.kind === 'item').map((x) => x.o);
  const types = [...new Set(items.map((i) => i.type))];
  // item choices (skirting, desk model, pose…) shared by every selected item
  const optLists = types.map((ty) => itemType(ty).opts || []);
  const sharedOpts = optLists.length ? optLists[0].filter((o) => optLists.every((l) => l.some((x) => x.key === o.key))) : [];
  const allHeights = types.length && types.every((ty) => itemType(ty).heights) ? itemType(types[0]).heights : null;
  const allTilt = types.length && types.every((ty) => itemType(ty).tilt);
  const screens = objs.filter((x) => x.t.kind === 'screen').map((x) => x.o);
  const walls = objs.filter((x) => x.t.kind === 'wall').map((x) => x.o);
  const val = (list, k, def) => (list.every((o) => (o[k] ?? def) === (list[0][k] ?? def)) ? list[0][k] ?? def : '');
  return (
    <div className="multi-edit">
      <h4>Change all {multi.length} together</h4>
      {common.map((k) => (
        <label key={k} className="field">{NUM_LABEL[k]}
          <NumInput key={k + same(k)} aria-label={NUM_LABEL[k]} step={k === 'rot' ? 15 : 0.1} placeholder="mixed" value={same(k)} onChange={(e) => { const n = parseFloat(e.target.value); if (Number.isFinite(n)) api.setNumber(k, n); }} />
        </label>
      ))}
      {common.includes('rot') && <div className="pair">{[0, 90, 180, 270].map((a) => <button key={a} className="btn small" onClick={() => api.setNumber('rot', a)}>{a}°</button>)}<button className="btn small" onClick={api.faceStage} title="Turn every one to face the stage">↻ Face stage</button></div>}
      {sharedOpts.map((o) => (
        <label key={o.key} className="field">{o.label}
          <select value={String(val(items, o.key, o.def))} onChange={(e) => { const c = o.choices.find(([v]) => String(v) === e.target.value); if (c) api.setFields('item', { [o.key]: c[0] }); }}>
            {val(items, o.key, o.def) === '' && <option value="">mixed</option>}
            {o.choices.map(([v, l]) => <option key={v} value={String(v)}>{l}</option>)}
          </select>
        </label>
      ))}
      {allHeights && <label className="field">Height<select value="" onChange={(e) => e.target.value && api.setFields('item', { height: Number(e.target.value) })}><option value="">Choose…</option>{allHeights.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>}
      {allTilt && <div className="field"><span>Tilt</span><div className="pair">{[0, 15, 45, 90].map((a) => <button key={a} className="btn small" onClick={() => api.setFields('item', { tilt: a })}>{a}°</button>)}</div></div>}
      {items.length > 0 && items.every((i) => i.type === 'door') && <div className="pair"><button className="btn small" onClick={() => api.setFields('item', { open: true })}>Open all</button><button className="btn small" onClick={() => api.setFields('item', { open: false })}>Close all</button></div>}
      {screens.length > 0 && <>
        <label className="field">Screen stand<select value={val(screens, 'mount', '')} onChange={(e) => e.target.value && api.setFields('screen', { mount: e.target.value })}>{val(screens, 'mount', '') === '' && <option value="">mixed</option>}{TV_MOUNTS.map((m) => <option key={m}>{m}</option>)}</select></label>
        <label className="field">Screen size (inch)<NumInput min="10" max="150" placeholder="mixed" value={val(screens, 'size', '')} onChange={(e) => { const n = parseFloat(e.target.value); if (n > 0) api.setFields('screen', { size: n }); }} /></label>
        <label className="check"><input type="checkbox" checked={screens.every((s) => s.pattern !== false)} onChange={(e) => api.setFields('screen', { pattern: e.target.checked })} /> Test pattern on these screens</label>
      </>}
      {walls.length > 0 && <>
        <div className="field"><span>LED brightness</span><input type="range" min="10" max="100" step="5" aria-label="LED brightness for all" value={val(walls, 'bright', 80) || 80} onChange={(e) => api.setFields('wall', { bright: Number(e.target.value) })} /></div>
        <label className="field">LED frame<select value={val(walls, 'frame', 'none')} onChange={(e) => e.target.value && api.setFields('wall', { frame: e.target.value })}>{val(walls, 'frame', 'none') === '' && <option value="">mixed</option>}<option value="none">No frame</option><option value="ground">Ground stack</option><option value="flying">Flying bar</option></select></label>
      </>}
      {!common.length && !sharedOpts.length && !screens.length && !walls.length && <p className="muted small">These have no setting in common. Pick one to change it alone.</p>}
    </div>
  );
}
function objOf(project, t) {
  if (t.kind === 'item') return project.items.find((i) => i.id === t.id);
  if (t.kind === 'screen') return project.led.screens.find((i) => i.id === t.id);
  if (t.kind === 'wall') return project.led.walls.find((i) => i.id === t.id);
  if (t.kind === 'sitem') return project.sound.items.find((i) => i.id === t.id);
  if (t.kind === 'uitem') return (project.util.items || []).find((i) => i.id === t.id);
  if (t.kind === 'truss') return project.lx.trusses.find((i) => i.id === t.id);
  if (t.kind === 'table') return project.tables && project.tables.list.find((i) => i.id === t.id);
  if (t.kind === 'fixture') return project.lx.placed[t.id];
  return null;
}
