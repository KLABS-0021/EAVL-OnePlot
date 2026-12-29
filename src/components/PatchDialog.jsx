// DMX patch: every fixture's universe and start address, plus a 512-box universe map.
import { useState } from 'react';
import { TYPE_COLOR, pad3, rangeLabel } from '../model/lx.js';
import NumInput from './NumInput.jsx';
import Backdrop from './Backdrop.jsx';

export default function PatchDialog({ fixtures, patch, setAddr, autoAll, onClose }) {
  const { res, occ, clash } = patch;
  const universes = [...new Set(fixtures.map((f) => res[f.key]?.u))].filter(Boolean).sort((a, b) => a - b);
  const [mapU, setMapU] = useState(universes[0] || 1);
  const u = universes.includes(mapU) ? mapU : universes[0] || 1;
  const A = occ[u] || [];
  const byKey = Object.fromEntries(fixtures.map((f) => [f.key, f]));
  const used = A.filter(Boolean).length;

  return (
    <Backdrop onMouseDown={onClose}>
      <div className="dialog wide patch-dlg" role="dialog" aria-label="DMX patch" onMouseDown={(e) => e.stopPropagation()}>
        <div className="dlg-head">
          <h2>DMX patch</h2>
          <span className={clash.size ? 'error' : 'ok'}>{clash.size ? `⚠ ${clash.size} fixtures clash` : '✓ No address clashes'}</span>
          <div className="grow" />
          <button className="btn primary" onClick={autoAll}>Auto address all</button>
          <button className="btn" onClick={onClose}>Close</button>
        </div>
        <p className="muted">Addresses fill by themselves from 001, and carry on in the next universe when one is full. Type a universe or start to change a light (“Typed”); the others then keep the address they had (“Kept”).</p>
        {fixtures.length === 0 ? <div className="empty">No fixtures in this show yet. Add them in the LX panel.</div> : (
          <div className="patch">
            <div className="patch-table">
              <table className="tbl">
                <thead><tr><th className="c-fid">FID</th><th className="c-name">Light</th><th>Model</th><th className="c-ch">Ch</th><th className="c-in">Universe</th><th className="c-in">Start</th><th className="c-range">Range</th><th className="c-st">Status</th></tr></thead>
                <tbody>
                  {fixtures.map((f) => {
                    const r = res[f.key];
                    const bad = clash.has(f.key);
                    return (
                      <tr key={f.key} className={bad ? 'bad' : ''}>
                        <td className="mono">{f.fid}</td>
                        <td><b>{f.name}</b><small>{f.pos || 'Not placed'}</small></td>
                        <td>{f.model}<small>{f.mode}</small></td>
                        <td className="mono">{f.noCh ? '?' : f.ch}</td>
                        <td><NumInput className="cell" aria-label={`Universe for ${f.name}`} min="1" max="64" value={r.u} onChange={(e) => { const v = parseInt(e.target.value, 10); if (v >= 1 && v <= 64) setAddr(f.key, { u: v, a: r.a || 1 }); }} /></td>
                        <td><NumInput className="cell" aria-label={`Start address for ${f.name}`} min="1" max="512" value={r.a || ''} onChange={(e) => { const v = parseInt(e.target.value, 10); if (v >= 1 && v <= 512) setAddr(f.key, { u: r.u, a: v }); }} /></td>
                        <td className="mono"><b>{rangeLabel(r)}</b></td>
                        <td className={bad ? 'error' : f.noCh ? 'need' : r.manual ? 'hint' : 'ok'}>{bad ? (r.a ? (r.end > 512 ? '⚠ Over 512' : '⚠ Clash') : '⚠ No room') : f.noCh ? '⚠ Channels?' : r.manual ? '✓ Typed' : r.kept ? '✓ Kept' : '✓ Auto'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="umap">
              <div className="pair">
                <b className="section-title">UNIVERSE MAP</b>
                <div className="grow" />
                {universes.map((x) => <button key={x} className={'chip' + (x === u ? ' on' : '')} onClick={() => setMapU(x)}>U{x}</button>)}
              </div>
              <div className="grid512">
                {Array.from({ length: 512 }, (_, i) => {
                  const c = i + 1, k = A[c], f = k ? byKey[k] : null;
                  return <span key={c} title={`U${u}.${pad3(c)} · ${f ? `${f.name} ch${c - res[k].a + 1}` : 'free'}`} style={{ background: !f ? '#EDF0F3' : clash.has(k) ? '#F04438' : TYPE_COLOR[f.type] }} />;
                })}
              </div>
              <div className="pair mono"><span>U{u}: {used} / 512 used</span><div className="grow" /><span>{512 - used} free</span></div>
              <p className="muted small">Colours = fixture type, red = clash. Hover a box to see the fixture.</p>
            </div>
          </div>
        )}
      </div>
    </Backdrop>
  );
}
