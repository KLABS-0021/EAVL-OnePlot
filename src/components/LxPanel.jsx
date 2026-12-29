// Left panel → LX tab: the fixtures used in this show (groups), and placing them on the plot.
import { FixtureIcon } from './FixtureIcon.jsx';
import { pad2, needsCh } from '../model/lx.js';
import NumInput from './NumInput.jsx';

export default function LxPanel({ project, library, fixtures, groupsApi, openLibrary, openPatch, selTruss, clashCount, heavy = [], onTruss }) {
  const groups = project.lx.groups;
  const totalCh = fixtures.reduce((s, f) => s + f.ch, 0);
  const count = {};
  const noCh = fixtures.filter((f) => f.noCh).length;

  return (
    <div className="panel-body">
      <div className="pair">
        <button className="btn" onClick={openLibrary}>Fixture library</button>
        <button className="btn primary" onClick={openPatch}>DMX patch</button>
      </div>
      <div className="totals">
        <span><b>{fixtures.length}</b> fixtures</span>
        <span><b>{totalCh}</b> ch</span>
        {clashCount > 0 && <span className="error">⚠ {clashCount} clash</span>}
      </div>
      {heavy.map(({ t, l }) => <button key={t.id} className="warn small row-warn" onClick={() => onTruss(t.id)}>⚠ {t.name} is too heavy: {l.kg} kg on a {l.limit} kg limit</button>)}
      {noCh > 0 && <p className="warn small">{noCh} light{noCh > 1 ? 's have' : ' has'} no channel count yet, so the DMX addresses are not final. Type it in the group below.</p>}

      <label className="field">Add to show
        <select value="" onChange={(e) => { const l = library.find((x) => x.id === e.target.value); if (l) groupsApi.add(l); }}>
          <option value="">{library.length ? '+ Choose from library…' : 'Library is empty: open Fixture library'}</option>
          {library.map((l) => <option key={l.id} value={l.id}>{l.brand} {l.model}</option>)}
        </select>
      </label>

      {groups.length === 0 && <div className="empty small">No fixtures yet. Add models to your library, then add them to this show.</div>}

      {groups.map((g) => {
        const lib = library.find((l) => l.id === g.lib);
        if (!lib) return <div key={g.id} className="group error">Missing library fixture <button className="linkbtn" onClick={() => groupsApi.remove(g.id)}>remove</button></div>;
        const first = (count[g.prefix] || 0) + 1;
        count[g.prefix] = (count[g.prefix] || 0) + g.qty;
        const mine = fixtures.filter((f) => f.gid === g.id);
        const placed = mine.filter((f) => f.placed && f.placed.pos !== 'Parking').length;
            const parked = mine.filter((f) => f.placed && f.placed.pos === 'Parking').length;
        return (
          <div key={g.id} className="group">
            <div className="group-head">
              <FixtureIcon type={lib.type} size={22} />
              <div className="grow">
                <b>{lib.brand} {lib.model}</b>
                <div className="muted small">{g.prefix} {pad2(first)}{g.qty > 1 ? `–${pad2(first + g.qty - 1)}` : ''}</div>
              </div>
              <button className="btn small danger" aria-label="Remove group" onClick={() => groupsApi.remove(g.id)}>×</button>
            </div>
            <div className="group-grid">
              <label>Mode<select value={g.mode} onChange={(e) => groupsApi.set(g.id, { mode: Number(e.target.value) })}>{lib.modes.map((m, i) => <option key={i} value={i}>{needsCh(m) ? m.name.replace(/\s*\(set ch\)/i, '') : `${m.name} · ${m.ch}ch`}</option>)}</select></label>
              {needsCh(lib.modes[g.mode] || lib.modes[0]) && <label className={Number(g.ch) ? '' : 'need'}>Channels each<NumInput aria-label={`Channels per ${lib.model}`} min="1" max="512" value={g.ch || ''} placeholder="?" onChange={(e) => { const v = parseInt(e.target.value, 10); if (v >= 1 && v <= 512) groupsApi.set(g.id, { ch: v }); }} /></label>}
              <label>Qty<NumInput min="1" max="300" presets={[1, 2, 4, 6, 8, 10, 12, 16, 20, 24, 32]} value={g.qty} onChange={(e) => { const v = parseInt(e.target.value, 10); if (v >= 1 && v <= 300) groupsApi.set(g.id, { qty: v }); }} /></label>
              <label>Prefix<input value={g.prefix} onChange={(e) => groupsApi.set(g.id, { prefix: e.target.value.toUpperCase() })} /></label>
              <label>FID start<NumInput min="1" presets={[1, 101, 201, 301, 401, 501, 601, 701]} value={g.fid} onChange={(e) => { const v = parseInt(e.target.value, 10); if (v >= 1) groupsApi.set(g.id, { fid: v }); }} /></label>
              <label>Universe<NumInput min="1" max="64" presets={[1, 2, 3, 4, 5, 6, 7, 8]} value={g.u} onChange={(e) => { const v = parseInt(e.target.value, 10); if (v >= 1 && v <= 64) groupsApi.set(g.id, { u: v }); }} /></label>
              <label>Position<input value={g.pos} placeholder="e.g. US Truss" onChange={(e) => groupsApi.set(g.id, { pos: e.target.value })} /></label>
            </div>
            <div className="pair">
              <span className={placed < g.qty ? 'hint small' : 'ok small'}>{placed}/{g.qty} in the room{parked ? ` · ${parked} parked above` : ''}</span>
              <div className="grow" />
              {placed < g.qty && <button className="btn small primary" onClick={() => groupsApi.place(g.id)}>{selTruss ? `Place on ${selTruss.name}` : 'Place on plot'}</button>}
            </div>
          </div>
        );
      })}
      {groups.length > 0 && <p className="muted small">Tip: select a truss first, then "Place" spreads the fixtures evenly along it.</p>}
    </div>
  );
}
