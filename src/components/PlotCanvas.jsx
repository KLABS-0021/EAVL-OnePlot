// The plot: a zoomable, pannable top view in metres.
// - Drag empty space to pan. Mouse wheel / pinch / buttons to zoom.
// - Click something to select it; drag to move it (snaps to 0.1 m).
// - Which things can be edited depends on the department: All = venue items, LX = trusses + fixtures.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { roomPolygon, stageRect } from '../model/project.js';
import { itemType, itemBox } from '../model/items.js';
import { addrLabel } from '../model/lx.js';
import { SymbolShape } from './FixtureIcon.jsx';
import { SpeakerShape, KindShape } from './SoundIcon.jsx';
import { conePath } from '../model/sound.js';
import { wallSpec, tvWidth } from '../model/led.js';

const snap = (n) => Math.round(n * 10) / 10;
const FX = 0.6; // fixture symbol size in metres (same for all)

export default function PlotCanvas(props) {
  const { project, seating, fixtures, patch, sel, placing, editVenue, editLx, dimVenue, dimLx, onPlace, onSelect, onMove, onCommit, onCursor, fitSignal } = props;
  const { soundLib = [], delays = {}, editSound, dimSound, showCoverage, cableDraft } = props;
  const { ledLib = [], editLed, dimLed, exportView } = props;
  const wrap = useRef(null);
  const svg = useRef(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [viewState, setView] = useState(null);
  // exportView: a fixed {x, y, w, h} in metres for printing (no zoom buttons, no events).
  const view = exportView || viewState;
  const pointers = useRef(new Map());
  const action = useRef(null);
  const v = project.venue;
  const lx = project.lx;
  const snd = project.sound;
  const led = project.led;

  const fit = () => {
    const pad = 3;
    const W = v.width + pad * 2, L = v.length + pad * 2;
    const ratio = size.h / size.w;
    const w = Math.max(W, L / ratio);
    setView({ x: -pad - (w - W) / 2, y: -pad - (w * ratio - L) / 2, w });
  };

  useLayoutEffect(() => {
    const el = wrap.current;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth || 800, h: el.clientHeight || 600 }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { fit(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [size.w, size.h, v.width, v.length, fitSignal]);

  useEffect(() => {
    const el = svg.current;
    if (!el) return undefined;
    const onWheel = (e) => { e.preventDefault(); zoomAt(toM(e), e.deltaY > 0 ? 1.12 : 1 / 1.12); };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  if (!view) return <div ref={wrap} className="canvas-wrap" />;
  const vh = exportView ? exportView.h : view.w * (size.h / size.w);

  function toM(e) {
    const r = svg.current.getBoundingClientRect();
    return { x: view.x + ((e.clientX - r.left) / r.width) * view.w, y: view.y + ((e.clientY - r.top) / r.height) * vh };
  }
  function zoomAt(p, factor) {
    setView((cur) => {
      const w = Math.min(400, Math.max(2, cur.w * factor));
      const k = w / cur.w;
      return { x: p.x - (p.x - cur.x) * k, y: p.y - (p.y - cur.y) * k, w };
    });
  }
  function posOf(t) {
    if (t.kind === 'item') return project.items.find((i) => i.id === t.id);
    if (t.kind === 'truss') return lx.trusses.find((i) => i.id === t.id);
    if (t.kind === 'sitem') return snd.items.find((i) => i.id === t.id);
    if (t.kind === 'wall') return led.walls.find((i) => i.id === t.id);
    if (t.kind === 'screen') return led.screens.find((i) => i.id === t.id);
    return lx.placed[t.id];
  }

  function down(e, target) {
    e.stopPropagation();
    try { svg.current.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) { action.current = { type: 'pinch' }; return; }
    const p = toM(e);
    // While placing or drawing a cable, every click places, even on top of other things.
    if (placing) { onPlace(snap(p.x), snap(p.y)); action.current = null; return; }
    if (target && target.kind === 'cable') { onSelect(target); action.current = null; return; }
    if (target) {
      const o = posOf(target);
      onSelect(target);
      action.current = { type: 'drag', target, dx: o.x - p.x, dy: o.y - p.y, moved: false };
    } else if (placing) {
      onPlace(snap(p.x), snap(p.y));
      action.current = null;
    } else {
      onSelect(null);
      action.current = { type: 'pan', sx: e.clientX, sy: e.clientY, view };
    }
  }
  function move(e) {
    const p = toM(e);
    onCursor(p);
    const prev = pointers.current.get(e.pointerId);
    if (prev) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, px: prev.x, py: prev.y });
    const a = action.current;
    if (!a) return;
    if (a.type === 'pinch' && pointers.current.size === 2) {
      const [p1, p2] = [...pointers.current.values()];
      const before = Math.hypot((p1.px ?? p1.x) - (p2.px ?? p2.x), (p1.py ?? p1.y) - (p2.py ?? p2.y));
      const now = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      if (before > 0 && now > 0) {
        const r = svg.current.getBoundingClientRect();
        const cx = (p1.x + p2.x) / 2, cy = (p1.y + p2.y) / 2;
        zoomAt({ x: view.x + ((cx - r.left) / r.width) * view.w, y: view.y + ((cy - r.top) / r.height) * vh }, before / now);
      }
    } else if (a.type === 'pan') {
      const r = svg.current.getBoundingClientRect();
      const k = a.view.w / r.width;
      setView({ ...a.view, x: a.view.x - (e.clientX - a.sx) * k, y: a.view.y - (e.clientY - a.sy) * k });
    } else if (a.type === 'drag') {
      a.moved = true;
      onMove(a.target, snap(p.x + a.dx), snap(p.y + a.dy));
    }
  }
  function up(e) {
    pointers.current.delete(e.pointerId);
    const a = action.current;
    if (a && a.type === 'drag' && a.moved) onCommit(a.target);
    if (pointers.current.size === 0) action.current = null;
  }

  const poly = roomPolygon(v);
  const st = stageRect(v);
  const fs = Math.max(0.25, Math.min(0.6, view.w / 70));
  const isSel = (kind, id) => sel && sel.kind === kind && sel.id === id;
  const lineW = view.w / 600;

  const svgEl = (
      <svg ref={svg} className="plot" xmlns="http://www.w3.org/2000/svg" viewBox={`${view.x} ${view.y} ${view.w} ${vh}`} {...(exportView ? { width: exportView.px, height: Math.round((exportView.px * vh) / view.w), fontFamily: 'Inter, Helvetica, Arial, sans-serif' } : {})} onPointerDown={(e) => down(e, null)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => onCursor(null)} role="img" aria-label="Venue plot">
        <defs>
          <pattern id="g1" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M1 0H0V1" fill="none" stroke="#EEF0F3" strokeWidth="0.03" /></pattern>
          <pattern id="g5" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="url(#g1)" /><path d="M5 0H0V5" fill="none" stroke="#DDE2E8" strokeWidth="0.05" /></pattern>
        </defs>
        <rect x={view.x - 1} y={view.y - 1} width={view.w + 2} height={vh + 2} fill="#FFFFFF" />
        <rect x={-200} y={-200} width={400 + v.width} height={400 + v.length} fill="url(#g5)" />

        {/* Venue */}
        <g opacity={dimVenue ? 0.45 : 1}>
          <polygon points={poly.map((p) => p.join(',')).join(' ')} fill="#FBFCFD" stroke="#1B2430" strokeWidth={0.15} />
          <text x={v.width / 2} y={-0.6} fontSize={fs} textAnchor="middle" fill="#6B7685">{v.width} m</text>
          <text x={-0.6} y={v.length / 2} fontSize={fs} textAnchor="middle" fill="#6B7685" transform={`rotate(-90 ${-0.6} ${v.length / 2})`}>{v.length} m</text>
          {st && (<g><rect x={st.x} y={st.y} width={st.w} height={st.h} fill="#F1F3F6" stroke="#1B2430" strokeWidth={0.08} /><text x={st.x + st.w / 2} y={st.h - 0.4} fontSize={fs} textAnchor="middle" fill="#98A2B3" fontWeight="700">STAGE {st.w} × {st.h} m</text></g>)}
          <text x={v.width / 2} y={(st ? st.h : 0) + 1.2} fontSize={fs} textAnchor="middle" fill="#98A2B3" fontWeight="700">DOWNSTAGE</text>
          <Seating seating={seating} />
          {project.items.map((it) => <Item key={it.id} it={it} fs={fs} editable={editVenue} onDown={(e) => (editVenue ? down(e, { kind: 'item', id: it.id }) : null)} />)}
        </g>

        {/* Sound coverage (under everything else) */}
        {showCoverage && !dimSound && (
          <g pointerEvents="none" clipPath="url(#room-clip)">
            <defs>
              <clipPath id="room-clip"><polygon points={poly.map((q) => q.join(',')).join(' ')} /></clipPath>
              {snd.items.filter((it) => it.kind === 'speaker').map((it) => {
                const l = soundLib.find((x) => x.id === it.libId); if (!l) return null;
                return (
                  <radialGradient key={it.id} id={'cov-' + it.id} gradientUnits="userSpaceOnUse" cx={it.x} cy={it.y} r={Number(l.throw) || 20}>
                    <stop offset="0" stopColor="#F04438" stopOpacity="0.38" /><stop offset="0.25" stopColor="#F79009" stopOpacity="0.3" />
                    <stop offset="0.5" stopColor="#FDB022" stopOpacity="0.22" /><stop offset="0.8" stopColor="#12B76A" stopOpacity="0.14" /><stop offset="1" stopColor="#12B76A" stopOpacity="0.03" />
                  </radialGradient>
                );
              })}
            </defs>
            {snd.items.filter((it) => it.kind === 'speaker').map((it) => {
              const l = soundLib.find((x) => x.id === it.libId); if (!l) return null;
              return <path key={it.id} d={conePath(it.x, it.y, it.rot || 0, Number(l.coverageH) || 90, Number(l.throw) || 20)} fill={`url(#cov-${it.id})`} stroke="#0E9384" strokeWidth={0.04} strokeDasharray="0.3 0.2" />;
            })}
          </g>
        )}

        {/* LX: trusses then fixtures */}
        <g opacity={dimLx ? 0.3 : 1}>
          {lx.trusses.map((t) => {
            const h = t.dir === 'h';
            const on = isSel('truss', t.id);
            return (
              <g key={t.id} onPointerDown={(e) => (editLx ? down(e, { kind: 'truss', id: t.id }) : null)} style={{ cursor: editLx ? 'grab' : 'default' }}>
                <rect x={h ? t.x : t.x - 0.15} y={h ? t.y - 0.15 : t.y} width={h ? t.len : 0.3} height={h ? 0.3 : t.len} fill={on ? '#D6E3FA' : '#FFFFFF'} stroke={on ? '#1F5FD6' : '#1B2430'} strokeWidth={0.05} />
                <path d={trussZigzag(t)} fill="none" stroke={on ? '#1F5FD6' : '#8A94A3'} strokeWidth={0.025} />
                <rect x={h ? t.x : t.x - 0.5} y={h ? t.y - 0.5 : t.y} width={h ? t.len : 1} height={h ? 1 : t.len} fill="transparent" />
                <text x={h ? t.x + t.len + 0.3 : t.x} y={h ? t.y + fs / 3 : t.y - 0.35} fontSize={fs * 0.85} textAnchor={h ? 'start' : 'middle'} fill={on ? '#1F5FD6' : '#3C4757'} fontWeight="700" pointerEvents="none">{t.name.toUpperCase()}</text>
              </g>
            );
          })}

          {fixtures.filter((f) => f.placed).map((f) => {
            const pl = f.placed, on = isSel('fixture', f.key);
            const r = patch.res[f.key], bad = patch.clash.has(f.key);
            const photo = lx.view === 'photo' && f.lib.photo;
            return (
              <g key={f.key} onPointerDown={(e) => (editLx ? down(e, { kind: 'fixture', id: f.key }) : null)} style={{ cursor: editLx ? 'grab' : 'default' }}>
                <g transform={`translate(${pl.x} ${pl.y}) rotate(${pl.rot || 0})`}>
                  {photo ? <image href={f.lib.photo} x={-0.42} y={-0.42} width={0.84} height={0.84} preserveAspectRatio="xMidYMid meet" /> : <g transform={`scale(${FX})`}><SymbolShape type={f.type} /></g>}
                  <circle r={0.5} fill="transparent" />
                  {on && <circle r={0.5} fill="none" stroke="#1F5FD6" strokeWidth={0.06} strokeDasharray="0.12 0.08" />}
                </g>
                {lx.showLabels && (
                  <g pointerEvents="none" fontFamily="JetBrains Mono, monospace" fontWeight="700" textAnchor="middle">
                    <text x={pl.x} y={pl.y + 0.6} fontSize={0.19} fill="#1B2430">{f.name}</text>
                    <text x={pl.x} y={pl.y + 0.82} fontSize={0.19} fill={bad ? '#D92D20' : '#1F5FD6'}>{addrLabel(r)}</text>
                  </g>
                )}
              </g>
            );
          })}
        </g>

        {/* LED / Video: walls and screens */}
        <g opacity={dimLed ? 0.3 : 1}>
          <defs>
            <linearGradient id="led-glow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#A78BFA" stopOpacity="0.55" /><stop offset="1" stopColor="#A78BFA" stopOpacity="0" /></linearGradient>
          </defs>
          {led.walls.map((w) => {
            const sp = wallSpec(w, ledLib);
            const W = sp.widthM || 1, on = isSel('wall', w.id);
            const curve = Number(w.curve) || 0;
            let shape;
            if (curve > 0) {
              const th = (curve * Math.PI) / 180, R = W / th;
              const ex = R * Math.sin(th / 2), ey = R - R * Math.cos(th / 2);
              shape = <path d={`M${-ex} ${ey} A${R} ${R} 0 0 1 ${ex} ${ey}`} fill="none" stroke={on ? '#1F5FD6' : '#7A5AF8'} strokeWidth={0.35} />;
            } else {
              shape = <rect x={-W / 2} y={-0.175} width={W} height={0.35} fill={led.showLed ? '#A78BFA' : '#EDE9FE'} stroke={on ? '#1F5FD6' : '#7A5AF8'} strokeWidth={0.06} />;
            }
            return (
              <g key={w.id} onPointerDown={(e) => (editLed ? down(e, { kind: 'wall', id: w.id }) : null)} style={{ cursor: editLed ? 'grab' : 'default' }}>
                <g transform={`translate(${w.x} ${w.y}) rotate(${w.rot || 0})`}>
                  {led.showLed && <rect x={-W / 2} y={0.18} width={W} height={Math.min(4, W / 2)} fill="url(#led-glow)" pointerEvents="none" />}
                  {shape}
                  <rect x={-W / 2} y={-0.5} width={W} height={1} fill="transparent" />
                  <text y={-0.45} fontSize={fs * 0.85} textAnchor="middle" fill={on ? '#1F5FD6' : '#5B3FD6'} fontWeight="700" pointerEvents="none">{w.name.toUpperCase()} · {sp.widthM} × {sp.heightM} m · {sp.pxW}×{sp.pxH}</text>
                </g>
              </g>
            );
          })}
          {led.screens.map((t) => {
            const W = tvWidth(t.size), on = isSel('screen', t.id);
            return (
              <g key={t.id} onPointerDown={(e) => (editLed ? down(e, { kind: 'screen', id: t.id }) : null)} style={{ cursor: editLed ? 'grab' : 'default' }}>
                <g transform={`translate(${t.x} ${t.y}) rotate(${t.rot || 0})`}>
                  <rect x={-W / 2} y={-0.06} width={W} height={0.12} fill={led.showLed ? '#A78BFA' : '#1B2430'} stroke={on ? '#1F5FD6' : '#1B2430'} strokeWidth={0.04} />
                  {t.mount === 'Prompter stand' ? <path d="M-0.25 0.06L0 0.55L0.25 0.06" fill="none" stroke="#7A5AF8" strokeWidth={0.05} /> : t.mount === 'Stand' ? <rect x={-0.3} y={0.06} width={0.6} height={0.3} fill="none" stroke="#7A5AF8" strokeWidth={0.04} /> : null}
                  <rect x={-Math.max(W, 0.9) / 2} y={-0.4} width={Math.max(W, 0.9)} height={0.9} fill="transparent" />
                  <text y={-0.2} fontSize={0.26} textAnchor="middle" fill={on ? '#1F5FD6' : '#5B3FD6'} fontWeight="700" pointerEvents="none">{t.size}" {t.use.toUpperCase()}</text>
                </g>
              </g>
            );
          })}
        </g>

        {/* Sound: cables, then speakers and gear */}
        <g opacity={dimSound ? 0.3 : 1}>
          {snd.cables.map((c) => {
            const on = isSel('cable', c.id);
            const mid = c.points[Math.floor((c.points.length - 1) / 2)];
            return (
              <g key={c.id} onPointerDown={(e) => (editSound ? down(e, { kind: 'cable', id: c.id }) : null)} style={{ cursor: editSound ? 'pointer' : 'default' }}>
                <polyline points={c.points.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke={on ? '#1F5FD6' : '#DC6803'} strokeWidth={0.1} strokeDasharray="0.4 0.25" />
                <polyline points={c.points.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke="transparent" strokeWidth={0.8} />
                <text x={mid.x + 0.3} y={mid.y - 0.25} fontSize={fs * 0.75} fill="#B54708" fontWeight="700" pointerEvents="none">{c.name} · {c.len} m</text>
              </g>
            );
          })}
          {snd.items.map((it) => {
            const on = isSel('sitem', it.id);
            const l = it.kind === 'speaker' ? soundLib.find((x) => x.id === it.libId) : null;
            const dl = delays[it.id];
            const label = it.name || (l ? l.model : it.kind.toUpperCase());
            return (
              <g key={it.id} onPointerDown={(e) => (editSound ? down(e, { kind: 'sitem', id: it.id }) : null)} style={{ cursor: editSound ? 'grab' : 'default' }}>
                <g transform={`translate(${it.x} ${it.y}) rotate(${-(it.rot || 0)})`}>
                  {it.kind === 'speaker' ? <SpeakerShape type={l?.type} /> : <KindShape kind={it.kind} micType={it.micType} />}
                  <circle r={0.55} fill="transparent" />
                  {on && <circle r={0.7} fill="none" stroke="#1F5FD6" strokeWidth={0.06} strokeDasharray="0.12 0.08" />}
                </g>
                <g pointerEvents="none" fontWeight="700" textAnchor="middle" fill="#0E7466">
                  <text x={it.x} y={it.y - 0.6} fontSize={0.26}>{label.toUpperCase()}</text>
                  {dl && <text x={it.x} y={it.y + 0.75} fontSize={0.24} fill="#B54708" fontFamily="JetBrains Mono, monospace">{dl.ms} ms</text>}
                </g>
              </g>
            );
          })}
          {cableDraft && cableDraft.length > 0 && (
            <g pointerEvents="none">
              <polyline points={cableDraft.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke="#DC6803" strokeWidth={0.1} />
              {cableDraft.map((q, i) => <circle key={i} cx={q.x} cy={q.y} r={0.12} fill="#DC6803" />)}
            </g>
          )}
        </g>

        <Selection sel={sel} project={project} lineW={lineW} viewW={view.w} />
      </svg>
  );
  if (exportView) return svgEl;

  return (
    <div ref={wrap} className={'canvas-wrap' + (placing ? ' placing' : '')}>
      {svgEl}
      <div className="zoom">
        <button aria-label="Zoom in" onClick={() => zoomAt({ x: view.x + view.w / 2, y: view.y + vh / 2 }, 1 / 1.25)}>+</button>
        <button aria-label="Zoom out" onClick={() => zoomAt({ x: view.x + view.w / 2, y: view.y + vh / 2 }, 1.25)}>−</button>
        <button aria-label="Fit to screen" onClick={fit}>Fit</button>
      </div>
      <div className="scalebar"><span style={{ width: (5 / view.w) * size.w }} />5 m</div>
    </div>
  );
}

function trussZigzag(t) {
  const h = t.dir === 'h', n = Math.max(1, Math.round(t.len / 0.5));
  let d = '';
  for (let i = 0; i <= n; i++) {
    const s = (t.len * i) / n, side = i % 2 ? 0.13 : -0.13;
    d += (i ? 'L' : 'M') + (h ? `${t.x + s} ${t.y + side}` : `${t.x + side} ${t.y + s}`);
  }
  return d;
}

function Selection({ sel, project, lineW, viewW }) {
  if (!sel || sel.kind !== 'item') return null;
  const it = project.items.find((i) => i.id === sel.id);
  if (!it) return null;
  const b = itemBox(it);
  return <rect x={it.x - b.w / 2 - 0.15} y={it.y - b.h / 2 - 0.15} width={b.w + 0.3} height={b.h + 0.3} fill="none" stroke="#1F5FD6" strokeWidth={lineW} strokeDasharray={`${viewW / 150} ${viewW / 250}`} pointerEvents="none" />;
}

function Seating({ seating }) {
  if (!seating || !seating.units.length) return null;
  const s = seating.size;
  if (seating.kind === 'round' || seating.kind === 'high') return <g fill="#FFFFFF" stroke="#A9B2BF" strokeWidth={0.05}>{seating.units.map((u, i) => <circle key={i} cx={u.x} cy={u.y} r={s / 2} />)}</g>;
  if (seating.kind === 'chair') return <g fill="#C3CAD4">{seating.units.map((u, i) => <rect key={i} x={u.x - s / 2} y={u.y - s / 2} width={s} height={s} />)}</g>;
  return <g fill="#FFFFFF" stroke="#A9B2BF" strokeWidth={0.05}>{seating.units.map((u, i) => <rect key={i} x={u.x - s / 2} y={u.y - seating.depth / 2} width={s} height={seating.depth} />)}</g>;
}

function Item({ it, fs, editable, onDown }) {
  const t = itemType(it.type);
  const b = itemBox(it);
  const x = it.x - b.w / 2, y = it.y - b.h / 2;
  const label = it.name || t.label;
  let shape;
  switch (t.shape) {
    case 'circle': shape = <circle cx={it.x} cy={it.y} r={b.w / 2} fill={t.fill} stroke={t.stroke} strokeWidth={0.06} />; break;
    case 'smoke': shape = (<g><circle cx={it.x} cy={it.y} r={b.w / 2} fill="#FFFFFF" stroke={t.stroke} strokeWidth={0.07} /><circle cx={it.x} cy={it.y} r={0.08} fill={t.stroke} /><circle cx={it.x} cy={it.y} r={2} fill="none" stroke={t.stroke} strokeWidth={0.04} strokeDasharray="0.25 0.2" opacity="0.6" /></g>); break;
    case 'door': shape = (<g transform={`rotate(${it.rot} ${it.x} ${it.y})`}><rect x={it.x - it.w / 2} y={it.y - 0.1} width={it.w} height={0.2} fill="#FFFFFF" /><path d={`M${it.x - it.w / 2} ${it.y} v${it.w} M${it.x - it.w / 2} ${it.y + it.w} A${it.w} ${it.w} 0 0 0 ${it.x + it.w / 2} ${it.y}`} fill="none" stroke={t.stroke} strokeWidth={0.06} /><rect x={it.x - it.w / 2} y={it.y - 0.3} width={it.w} height={it.w + 0.3} fill="transparent" /></g>); break;
    case 'area': shape = <rect x={x} y={y} width={b.w} height={b.h} fill={t.fill} stroke={t.stroke} strokeWidth={0.08} strokeDasharray="0.4 0.25" />; break;
    case 'text': shape = <rect x={x} y={y} width={b.w} height={b.h} fill="transparent" />; break;
    default: shape = <rect x={x} y={y} width={b.w} height={b.h} fill={t.fill} stroke={t.stroke} strokeWidth={0.06} />;
  }
  const showName = t.shape === 'area' || t.shape === 'text' || it.name;
  return (
    <g onPointerDown={onDown} style={{ cursor: editable ? 'grab' : 'default' }} className="item">
      {shape}
      <rect x={it.x - Math.max(b.w, 0.9) / 2} y={it.y - Math.max(b.h, 0.9) / 2} width={Math.max(b.w, 0.9)} height={Math.max(b.h, 0.9)} fill="transparent" />
      {showName && <text x={it.x} y={t.shape === 'area' || t.shape === 'text' ? it.y + fs / 3 : y - 0.2} fontSize={t.shape === 'text' ? fs * 1.2 : fs} textAnchor="middle" fill={t.shape === 'area' ? t.stroke : '#1B2430'} fontWeight="700" pointerEvents="none">{label.toUpperCase()}</text>}
    </g>
  );
}
