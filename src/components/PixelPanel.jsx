// Left panel → Pixel tab: LED tape strips (MADRIX-style preview). Add a strip along the stage edge,
// a truss or round an item, or draw one on the plan; pick its effect and colours. Preview only.
import { EFFECTS, PPM, CLIENT_DEFAULT, stripLength, pixelCount } from '../model/pixel.js';

export default function PixelPanel({ pixel, pixApi, selId, onSelect, quick, drawing, startDraw, finishDraw, cancelDraw }) {
  const strips = pixel.strips || [];
  const s = strips.find((x) => x.id === selId) || null;
  const set = (patch) => s && pixApi.set(s.id, patch);
  const total = strips.reduce((n, x) => n + pixelCount(x), 0);
  return (
    <div className="panel-body pixel-panel">
      <div className="section-title">ADD LED TAPE</div>
      <div className="pix-add">
        <button className="btn small" onClick={quick.stage} disabled={!quick.hasStage} title="Along the front edge (nose) of the stage">Stage edge</button>
        <select className="btn small" value="" aria-label="On a truss" onChange={(e) => { if (e.target.value) quick.truss(e.target.value); }} disabled={!quick.trusses.length}>
          <option value="">On a truss ▾</option>
          {quick.trusses.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <select className="btn small" value="" aria-label="Round an item" onChange={(e) => { if (e.target.value) quick.item(e.target.value); }} disabled={!quick.items.length}>
          <option value="">Round an item ▾</option>
          {quick.items.map((it) => <option key={it.id} value={it.id}>{it.label}</option>)}
        </select>
        {drawing
          ? <><button className="btn small primary" onClick={finishDraw} disabled={drawing.length < 2}>Finish strip</button><button className="btn small" onClick={cancelDraw}>Cancel</button></>
          : <button className="btn small" onClick={startDraw} title="Click points on the plan, then Finish (or Enter)">✎ Draw on the plan</button>}
      </div>
      {drawing && <p className="hint small">Click the plan for each corner · {drawing.length} point{drawing.length === 1 ? '' : 's'}. Enter = finish, Esc = cancel.</p>}

      <div className="section-title">STRIPS <span className="muted">{strips.length} · {total.toLocaleString()} pixels</span></div>
      {!strips.length && <p className="muted small">No LED tape yet. Add one above. Dotline and Pixel Line fixtures stay in LX.</p>}
      <div className="pix-list">
        {strips.map((x) => (
          <button key={x.id} className={'pix-row' + (x.id === selId ? ' on' : '')} onClick={() => onSelect(x.id === selId ? null : x.id)}>
            <i style={{ background: `linear-gradient(90deg, ${(x.colors && x.colors.length ? x.colors : CLIENT_DEFAULT).join(',')})` }} />
            <b>{x.name}</b><span className="muted small">{stripLength(x)} m · {pixelCount(x)} px</span>
          </button>
        ))}
      </div>

      {s && (
        <div className="pix-edit">
          <label className="field">Name<input value={s.name} onChange={(e) => set({ name: e.target.value })} /></label>
          <label className="field">Effect<select value={s.effect || 'solid'} onChange={(e) => set({ effect: e.target.value })}>{EFFECTS.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
          <div className="field"><span>Colours {s.follow === 'looks' && <span className="muted small">(from the current look)</span>}</span>
            <div className="pair">
              {(s.colors && s.colors.length ? s.colors : CLIENT_DEFAULT).map((c, i) => <input key={i} type="color" aria-label={`Colour ${i + 1}`} value={c} onChange={(e) => set({ colors: (s.colors && s.colors.length ? s.colors : CLIENT_DEFAULT).map((z, j) => (j === i ? e.target.value : z)) })} />)}
              {(s.colors || []).length < 5 && <button className="btn small" onClick={() => set({ colors: [...(s.colors && s.colors.length ? s.colors : CLIENT_DEFAULT), '#FFFFFF'] })} aria-label="Add a colour">+</button>}
              {(s.colors || []).length > 1 && <button className="btn small" onClick={() => set({ colors: s.colors.slice(0, -1) })} aria-label="Remove a colour">−</button>}
            </div>
          </div>
          <label className="field">Follows<select value={s.follow || 'none'} onChange={(e) => set({ follow: e.target.value })}>
            <option value="none">Its own colours and speed</option><option value="looks">The looks (colours change with each look)</option><option value="music">The music show (moves on the beat)</option>
          </select></label>
          <div className="field"><span>Speed <b>{(s.speed ?? 1).toFixed(1)}×</b></span><input type="range" min="0" max="4" step="0.1" aria-label="Speed" value={s.speed ?? 1} onChange={(e) => set({ speed: Number(e.target.value) })} /></div>
          <div className="field"><span>Brightness <b>{s.bright ?? 100}%</b></span><input type="range" min="5" max="100" step="5" aria-label="Brightness" value={s.bright ?? 100} onChange={(e) => set({ bright: Number(e.target.value) })} /></div>
          <div className="row2">
            <label className="field">Pixels / m<select value={s.ppm || 60} onChange={(e) => set({ ppm: Number(e.target.value) })}>{PPM.map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
            <label className="field">Height (m)<input type="number" min="0" max="20" step="0.05" value={s.z ?? 0} onChange={(e) => { const n = parseFloat(e.target.value); if (Number.isFinite(n)) set({ z: n }); }} /></label>
          </div>
          <label className="check"><input type="checkbox" checked={!!s.closed} onChange={(e) => set({ closed: e.target.checked })} /> Goes all the way round (closed loop)</label>
          <p className="muted small">{stripLength(s)} m · {pixelCount(s)} pixels · about {Math.ceil((pixelCount(s) * 3) / 512)} DMX universe{Math.ceil((pixelCount(s) * 3) / 512) === 1 ? '' : 's'} (RGB)</p>
          <div className="row2">
            <button className="btn" onClick={() => onSelect(pixApi.duplicate(s.id))}>Duplicate</button>
            <button className="btn danger" onClick={() => { pixApi.remove(s.id); onSelect(null); }}>Delete</button>
          </div>
        </div>
      )}
      <p className="hint small">Preview only: the effects play in 2D and 3D, with the looks and the music show. Nothing is sent to real lights.</p>
    </div>
  );
}
