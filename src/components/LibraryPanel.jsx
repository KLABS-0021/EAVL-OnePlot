// The Library (key L): every item you can put on the plan, in one place.
// Search (small typos are fine), ★ favourites, categories in their own colours.
// Drag an item onto the 2D plan or the 3D view, or click it and then tap the plan.
import { useMemo, useRef, useState, useEffect } from 'react';
import { CATS, catOf, searchCatalog } from '../model/catalog.js';

export const DRAG_TYPE = 'application/x-oneplot-place';

export default function LibraryPanel({ entries, favs, toggleFav, recent = [], onPick, onClose, placingKey }) {
  const [q, setQ] = useState('');
  const [tab, setTab] = useState(favs.length ? 'fav' : 'all');
  const input = useRef(null);
  useEffect(() => { if (!window.matchMedia || !window.matchMedia('(pointer: coarse)').matches) input.current?.focus(); }, []); // no pop-up keyboard on the iPad
  const list = useMemo(() => {
    let l = searchCatalog(entries, q);
    if (!q && tab === 'fav') l = l.filter((e) => favs.includes(e.key));
    else if (!q && tab === 'recent') l = recent.map((k) => entries.find((e) => e.key === k)).filter(Boolean);
    else if (!q && tab !== 'all') l = l.filter((e) => e.cat === tab);
    return l;
  }, [entries, q, tab, favs, recent]);
  // group by category (search results keep their best-first order inside each group)
  const groups = useMemo(() => {
    if (q) return [[null, list]];
    const m = new Map();
    list.forEach((e) => { if (!m.has(e.cat)) m.set(e.cat, []); m.get(e.cat).push(e); });
    return CATS.filter((c) => m.has(c.id)).map((c) => [c, m.get(c.id)]);
  }, [list, q]);
  const usedCats = CATS.filter((c) => entries.some((e) => e.cat === c.id));
  return (
    <div className="panel-body lib-panel">
      <div className="lib-search">
        <span aria-hidden="true">⌕</span>
        <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: beam, chair, generator…" aria-label="Search the library" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); e.nativeEvent.stopPropagation(); if (q) setQ(''); else onClose(); } if (e.key === 'Enter' && list[0]) onPick(list[0].placing, list[0].key); }} />
        {q && <button className="linkbtn" onClick={() => setQ('')} aria-label="Clear search">✕</button>}
      </div>
      <div className="lib-tabs" role="tablist" aria-label="Library sections">
        <button role="tab" aria-selected={tab === 'fav'} className={tab === 'fav' ? 'on' : ''} onClick={() => { setTab('fav'); setQ(''); }}>★ Favourites</button>
        {recent.length > 0 && <button role="tab" aria-selected={tab === 'recent'} className={tab === 'recent' ? 'on' : ''} onClick={() => { setTab('recent'); setQ(''); }}>Recent</button>}
        <button role="tab" aria-selected={tab === 'all'} className={tab === 'all' ? 'on' : ''} onClick={() => { setTab('all'); setQ(''); }}>All</button>
        {usedCats.map((c) => <button key={c.id} role="tab" aria-selected={tab === c.id} className={tab === c.id ? 'on' : ''} style={{ '--cat': c.color }} onClick={() => { setTab(c.id); setQ(''); }}><i />{c.label}</button>)}
      </div>
      <div className="lib-list">
        {!list.length && <p className="muted small lib-empty">{tab === 'fav' && !q ? 'No favourites yet. Tap ☆ on any item to keep it here.' : `Nothing matches “${q}”.`}</p>}
        {groups.map(([c, items]) => (
          <section key={c ? c.id : 'results'}>
            {c && <h4 className="lib-cat" style={{ '--cat': c.color }}>{c.label}<span>{items.length}</span></h4>}
            {items.map((e) => {
              const cc = catOf(e.cat);
              const fav = favs.includes(e.key);
              return (
                <div key={e.key} className={'lib-row' + (placingKey === e.key ? ' on' : '')} draggable
                  onDragStart={(ev) => { ev.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ placing: e.placing, key: e.key })); ev.dataTransfer.effectAllowed = 'copy'; }}
                  title="Drag onto the plan, or click then tap the plan">
                  <button className="lib-pick" onClick={() => onPick(e.placing, e.key)}>
                    <i style={{ background: cc.color }} />
                    <span className="lib-name">{e.label}</span>
                    <span className="lib-sub">{q ? `${cc.label}${e.sub && e.sub !== cc.label ? ' · ' + e.sub : ''}` : e.sub === cc.label ? '' : e.sub}</span>
                  </button>
                  <button className={'lib-star' + (fav ? ' on' : '')} aria-pressed={fav} aria-label={fav ? `Remove ${e.label} from favourites` : `Add ${e.label} to favourites`} onClick={() => toggleFav(e.key)}>{fav ? '★' : '☆'}</button>
                </div>
              );
            })}
          </section>
        ))}
      </div>
      <p className="hint small lib-foot">Drag onto the plan (2D or 3D), or click and tap where it goes. Click it on the plan to change it on the right.</p>
    </div>
  );
}
