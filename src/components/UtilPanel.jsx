// Left panel → Utilities: what is on the plan, cable totals by type, power and rigging.
import { UTIL_TYPES, UTIL_GROUPS, utilType, utilSummary, CABLE_TYPES, cableLabel, cableColor } from '../model/util.js';

export default function UtilPanel({ project, onSelect, setPlacing }) {
  const items = project.util.items || [];
  const sum = utilSummary(project);
  return (
    <div className="panel-body util-panel">
      <p className="hint small">Power, cables, rigging, crew and safety. These stay hidden in LX, SX and LED/Vid so those plots stay clean.</p>
      {UTIL_GROUPS.map(([g, gl]) => {
        const list = items.filter((i) => utilType(i.type).group === g);
        return (
          <div key={g}>
            <div className="section-title">{gl.toUpperCase()}{list.length ? ` (${list.length})` : ''}</div>
            <div className="chips">
              {UTIL_TYPES.filter((t) => t.group === g).map((t) => <button key={t.id} className="chip" onClick={() => setPlacing({ type: 'util', id: t.id })} title={`Add ${t.label}`}>+ {t.label}</button>)}
            </div>
            {list.map((i) => (
              <button key={i.id} className="row-btn" onClick={() => onSelect({ kind: 'uitem', id: i.id })}>
                <span className="grow">{i.name}</span>
                <span className="muted small">{i.amps ? `${i.amps} A${i.phase === '3' ? ' 3-ph' : ''}` : i.kva ? `${i.kva} kVA` : i.kg ? `${i.kg} kg` : utilType(i.type).label}</span>
              </button>
            ))}
            {g === 'cables' && (
              <>
                {project.sound.cables.map((c) => (
                  <button key={c.id} className="row-btn" onClick={() => onSelect({ kind: 'cable', id: c.id })}>
                    <i className="cable-dot" style={{ background: cableColor(c.type) }} /><span className="grow">{c.name}</span><b className="mono">{c.len} m</b>
                  </button>
                ))}
                {Object.keys(sum.byType).length > 0 && (
                  <div className="util-totals">
                    {CABLE_TYPES.filter(([id]) => sum.byType[id]).map(([id]) => <span key={id}><i className="cable-dot" style={{ background: cableColor(id) }} />{cableLabel(id)} {sum.byType[id]} m</span>)}
                    <b>Total {sum.cableTotal} m</b>
                  </div>
                )}
              </>
            )}
            {g === 'rigging' && sum.rigLoad > 0 && <p className="muted small">Total load on hang points / motors: {sum.rigLoad} kg</p>}
          </div>
        );
      })}
    </div>
  );
}
