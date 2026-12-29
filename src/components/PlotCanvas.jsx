// The plot: a zoomable, pannable top view in metres.
// - Drag on empty space to draw a box: everything inside is selected. Drag any selected item to move them all.
// - Scroll = move up/down, Shift+scroll = left/right, Ctrl+scroll = up/down, Shift+Ctrl+scroll (or pinch) = zoom.
// - Phone / iPad: one finger draws the box, two fingers move and zoom.
// - Click something to select it; drag to move it (snaps to 0.1 m). Double-click / double-tap a light to set its DMX address.
// - Which things can be edited depends on the department: All = venue items, LX = trusses + fixtures.
import { useSettings, mFt } from '../store/settings.js';
import { useClock } from '../store/clock.js';
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { roomPolygon, stageRect, stageParts, runwayX, rotPt } from '../model/project.js';
import { trussKind, trussAngle, trussMid } from '../model/truss.js';
import { utilType, cableColor } from '../model/util.js';
import { itemType, itemBox, itemHeight } from '../model/items.js';
import { addrLabel } from '../model/lx.js';
import { SymbolShape } from './FixtureIcon.jsx';
import { SpeakerShape, KindShape } from './SoundIcon.jsx';
import { conePath } from '../model/sound.js';
import { wallSpec, tvWidth } from '../model/led.js';
import { smartSnap } from '../model/guides.js';
import { stripSamples, pixelColor } from '../model/pixel.js';
import { beamOf, beamEnd, moveAim, emptyShow, beamShapes, hangHeight, isLit, movePlan, GOBO_SHAPES } from '../model/showlight.js';

const snap = (n) => Math.round(n * 10) / 10;
const GUIDE_KINDS = new Set(['item', 'sitem', 'wall', 'screen', 'table', 'uitem']);
const FX = 0.6; // fixture symbol size in metres (same for all)

function PlotCanvas(props) {
  const appSet = useSettings();
  const { project, seating, fixtures, patch, sel, placing, editVenue, editLx, dimVenue, dimLx, onPlace, onSelect, onMove, onCommit, onCursor, fitSignal } = props;
  const { soundLib = [], delays = {}, editSound, dimSound, showCoverage, cableDraft } = props;
  const { ledLib = [], editLed, dimLed, exportView } = props;
  // see-through level of each department (the PDF is always solid)
  const fd = (dept, base = 1) => { const k = exportView ? 1 : Number((props.fade || {})[dept] ?? 1); return { opacity: base * k, style: k > 0 ? undefined : { display: 'none' } }; };
  const { multi = [], onMulti, onGroupStart, onGroupMove, onGroupEnd, onEditAddr, selectAll, showLight, onContext } = props;
  const showTime = useClock(props.clock, props.showTime ?? null);
  const plotGroups = (project.lx && project.lx.plotGroups) || [];
  const groupOf = (t) => { const g = plotGroups.find((gr) => gr.members.some((m) => m.kind === t.kind && m.id === t.id)); return g ? g.members : null; };
  const longPress = useRef(null);
  const [box, setBox] = useState(null);
  const [guides, setGuides] = useState([]);
  const keys = useRef({ shift: false, ctrl: false });
  const lastTap = useRef({ id: null, t: 0 });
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
    // include the parking rows above the room, and the venue plan picture while tracing
    const u = !exportView && v.underlay && v.underlay.show !== false ? v.underlay : null;
    const ib = project.items.map((it) => { const b = itemBox(it); return [it.x - b.w / 2 - 1, it.y - b.h / 2 - 1, it.x + b.w / 2 + 1, it.y + b.h / 2 + 1]; });
    const x0 = Math.min(-pad, u ? u.x - 1 : 0, ...ib.map((q) => q[0])), x1 = Math.max(v.width + pad, u ? u.x + u.w + 1 : 0, ...ib.map((q) => q[2]));
    const top = Math.min(-pad, ...Object.values(lx.placed || {}).map((q) => q.y - 1.2), u ? u.y - 1 : 0, ...ib.map((q) => q[1]));
    const bottom = Math.max(v.length + pad, u ? u.y + u.h + 1 : 0, ...ib.map((q) => q[3]));
    const W = x1 - x0, L = bottom - top;
    const ratio = size.h / size.w;
    const w = Math.max(W, L / ratio);
    setView({ x: x0 - (w - W) / 2, y: top - (w * ratio - L) / 2, w });
  };

  useLayoutEffect(() => {
    const el = wrap.current;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth || 800, h: el.clientHeight || 600 }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { fit(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [size.w, size.h, v.width, v.length, fitSignal]);

  // Remember which keys are really held (a trackpad pinch also reports Ctrl, without the key).
  useEffect(() => {
    if (exportView) return undefined;
    const set = (e) => { keys.current = { shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey }; };
    const clear = () => { keys.current = { shift: false, ctrl: false }; };
    window.addEventListener('keydown', set); window.addEventListener('keyup', set); window.addEventListener('blur', clear);
    return () => { window.removeEventListener('keydown', set); window.removeEventListener('keyup', set); window.removeEventListener('blur', clear); };
  }, [exportView]);

  useEffect(() => {
    const el = svg.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const realCtrl = keys.current.ctrl;
      const shift = e.shiftKey || keys.current.shift;
      const pinch = e.ctrlKey && !realCtrl; // trackpad pinch
      const d = (e.deltaMode === 1 ? 16 : 1) * (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX);
      if (pinch || (shift && realCtrl)) { zoomAt(toM(e), Math.exp(d * 0.0022)); return; }
      const k = view.w / (svg.current.getBoundingClientRect().width || 1);
      if (shift) setView((c) => ({ ...c, x: c.x + d * k }));                      // left / right
      else if (realCtrl) setView((c) => ({ ...c, y: c.y + d * k }));              // up / down
      else setView((c) => ({ ...c, x: c.x + e.deltaX * k, y: c.y + e.deltaY * k })); // normal scroll / two-finger trackpad
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  // keyboard zoom (+ / −) from the editor
  useEffect(() => {
    if (!props.zoomSignal || !view) return;
    const vhh = view.w * (size.h / size.w);
    zoomAt({ x: view.x + view.w / 2, y: view.y + vhh / 2 }, props.zoomSignal.dir > 0 ? 1 / 1.25 : 1.25);
  }, [props.zoomSignal]); // eslint-disable-line react-hooks/exhaustive-deps
  // hold Space and drag to pan (like Photoshop)
  const spaceDown = useRef(false);
  const [hoverPt, setHoverPt] = useState(null);
  useEffect(() => {
    const typing = (e) => /textarea|select/i.test(e.target.tagName) || (/input/i.test(e.target.tagName) && !['checkbox', 'radio', 'file', 'button', 'range', 'color'].includes(e.target.type));
    const dn = (e) => { if (e.code === 'Space' && !typing(e)) { spaceDown.current = true; if (wrap.current) wrap.current.classList.add('panning'); e.preventDefault(); } };
    const up = (e) => { if (e.code === 'Space') { spaceDown.current = false; if (wrap.current) wrap.current.classList.remove('panning'); } };
    window.addEventListener('keydown', dn); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', dn); window.removeEventListener('keyup', up); };
  }, []);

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
    if (t.kind === 'aim') { const b = beams.find((z) => z.key === t.id); return b ? { x: b.ax, y: b.ay } : { x: 0, y: 0 }; }
    if (t.kind === 'item') return project.items.find((i) => i.id === t.id);
    if (t.kind === 'truss') return lx.trusses.find((i) => i.id === t.id);
    if (t.kind === 'sitem') return snd.items.find((i) => i.id === t.id);
    if (t.kind === 'wall') return led.walls.find((i) => i.id === t.id);
    if (t.kind === 'screen') return led.screens.find((i) => i.id === t.id);
    if (t.kind === 'table') return seating && seating.units.find((u) => u.id === t.id);
    if (t.kind === 'uitem') return (project.util.items || []).find((u) => u.id === t.id);
    if (t.kind === 'pstrip' || t.kind === 'ppoint') { const [sid, i] = String(t.id).split(':'); const st = ((project.pixel && project.pixel.strips) || []).find((z) => z.id === sid); return st && st.points.length ? st.points[t.kind === 'ppoint' ? Number(i) : 0] || st.points[0] : { x: 0, y: 0 }; }
    if (t.kind === 'stage') { const s0 = stageRect(v); return t.id === 'runway' ? rotPt(runwayX(v), s0.front, s0.cx, s0.cy, s0.rot) : { x: s0.x, y: s0.y }; }
    return lx.placed[t.id];
  }

  // ---------- smart guides: sizes of things on the plan (centre + half width / depth) ----------
  function boxOfTarget(t) {
    const o = posOf(t);
    if (!o) return null;
    if (t.kind === 'item') { const b = itemBox(o); return { x: o.x, y: o.y, hw: b.w / 2, hh: b.h / 2 }; }
    if (t.kind === 'wall') { const sp = wallSpec(o, ledLib); return { x: o.x, y: o.y, hw: (sp.widthM || 1) / 2, hh: 0.15 }; }
    if (t.kind === 'screen') return { x: o.x, y: o.y, hw: tvWidth(o.size) / 2, hh: 0.2 };
    if (t.kind === 'table') { const sz = o.size ?? (seating && seating.size) ?? 1.8; return { x: o.x, y: o.y, hw: sz / 2, hh: (o.depth ?? (seating && seating.depth) ?? sz) / 2 }; }
    if (t.kind === 'sitem' || t.kind === 'uitem' || t.kind === 'fixture') return { x: o.x, y: o.y, hw: 0.3, hh: 0.3 };
    return null;
  }
  function guideBoxes(skip) {
    const out = [];
    const add = (t, extra) => { if (t.kind === skip.kind && t.id === skip.id) return; const b = boxOfTarget(t); if (b) out.push({ ...b, ...extra }); };
    const same = (k) => ({ mirror: skip.kind === k });
    project.items.forEach((i) => { const T = itemType(i.type); if (T.shape === 'room' || T.shape === 'text') return; add({ kind: 'item', id: i.id }, { mirror: skip.kind === 'item' && (project.items.find((z) => z.id === skip.id) || {}).type === i.type }); });
    snd.items.forEach((i) => add({ kind: 'sitem', id: i.id }, same('sitem')));
    led.walls.forEach((w) => add({ kind: 'wall', id: w.id }, same('wall')));
    led.screens.forEach((w) => add({ kind: 'screen', id: w.id }, same('screen')));
    (project.util.items || []).forEach((u) => add({ kind: 'uitem', id: u.id }, same('uitem')));
    if (seating && seating.manual) seating.units.forEach((u) => add({ kind: 'table', id: u.id }, same('table')));
    const st = stageRect(v);
    if (st && !st.rot) out.push({ x: st.cx, y: st.cy, hw: st.w / 2, hh: st.h / 2 });
    return out;
  }
  function centreLine() { const st = stageRect(v); return st ? st.cx : v.width / 2; }

  function down(e, target) {
    e.stopPropagation();
    try { svg.current.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    // Right-click: menu for the light (or truss) under the pointer.
    if (e.button === 2) {
      action.current = null;
      if (target && onContext && target.kind !== 'cable') onContext(target, e.clientX, e.clientY);
      return;
    }
    // Space+drag or middle button: pan the plan
    if (!exportView && (spaceDown.current || e.button === 1)) { action.current = { type: 'pan', sx: e.clientX, sy: e.clientY, view }; return; }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (longPress.current) { clearTimeout(longPress.current.t); longPress.current = null; }
    if (pointers.current.size === 2) { setBox(null); action.current = { type: 'pinch' }; return; }
    // Phone / iPad: long-press a light to open the same menu.
    if (e.pointerType !== 'mouse' && target && onContext && target.kind !== 'aim' && target.kind !== 'cable') {
      const cx = e.clientX, cy = e.clientY;
      longPress.current = { x: cx, y: cy, t: setTimeout(() => { longPress.current = null; action.current = null; onContext(target, cx, cy); }, 550) };
    }
    const p = toM(e);
    // While placing or drawing a cable, every click places, even on top of other things.
    if (placing) { onPlace(snap(p.x), snap(p.y), p); action.current = null; return; }
    // Double-click / double-tap a light: edit its DMX address on the plot.
    if (target && target.kind === 'fixture' && onEditAddr) {
      const now = Date.now();
      if (lastTap.current.id === target.id && now - lastTap.current.t < 400) {
        lastTap.current = { id: null, t: 0 };
        action.current = null;
        onEditAddr(target.id, e.clientX, e.clientY);
        return;
      }
      lastTap.current = { id: target.id, t: now };
    }
    // Aim point of a light (SHOW LIGHT): drag it; with many lights selected, all their aims move together.
    if (target && target.kind === 'aim') {
      const o = posOf(target);
      if (!multi.some((m) => m.kind === 'fixture' && m.id === target.id)) onSelect({ kind: 'fixture', id: target.id });
      action.current = { type: 'drag', target, dx: o.x - p.x, dy: o.y - p.y, moved: false };
      return;
    }
    // Shift+click: add to / take out of the selection (a grouped light brings its whole group).
    if (target && e.shiftKey && onMulti && target.kind !== 'aim' && target.kind !== 'cable') {
      const key = (m) => m.kind + ':' + m.id;
      const cur = multi.length ? [...multi] : sel ? [sel] : [];
      const add = (!e.altKey && groupOf(target)) || [target];
      const has = cur.some((m) => key(m) === key(target));
      const next = has ? cur.filter((m) => !add.some((x) => key(x) === key(m))) : [...cur, ...add.filter((x) => !cur.some((m) => key(m) === key(x)))];
      if (next.length === 1) { onMulti([]); onSelect(next[0]); } else { onSelect(null); onMulti(next); }
      action.current = null;
      return;
    }
    // Light in a group: a click picks the whole group (Alt+click = just this light).
    const grp = target && !e.altKey ? groupOf(target) : null;
    if (grp && grp.length > 1) {
      if (onMulti) onMulti(grp);
      if (onGroupStart) onGroupStart(grp);
      action.current = { type: 'group', sx: p.x, sy: p.y, moved: false };
      return;
    }
    // Item inside a multi-selection: move the whole selection.
    if (target && !e.altKey && multi.length > 1 && multi.some((m) => m.kind === target.kind && m.id === target.id)) {
      if (onGroupStart) onGroupStart();
      action.current = { type: 'group', sx: p.x, sy: p.y, moved: false };
      return;
    }
    if (target && target.kind === 'cable') { onSelect(target); action.current = null; return; }
    if (target) {
      const o = posOf(target);
      onSelect(target);
      action.current = { type: 'drag', target, dx: o.x - p.x, dy: o.y - p.y, moved: false };
    } else {
      // Empty space: draw a selection box.
      action.current = { type: 'box', x0: p.x, y0: p.y };
      setBox({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
    }
  }

  // Everything that can be picked with the box in this department.
  function candidates() {
    const out = [];
    const all = !!selectAll;
    project.items.forEach((it) => { if (props.canEditItem ? props.canEditItem(it) : editVenue) out.push({ kind: 'item', id: it.id, x: it.x, y: it.y }); });
    if (editVenue && seating && seating.manual) seating.units.forEach((u) => out.push({ kind: 'table', id: u.id, x: u.x, y: u.y }));
    if (editLx || all) {
      lx.trusses.forEach((t) => { const m = trussMid(t); out.push({ kind: 'truss', id: t.id, x: m.x, y: m.y }); });
      fixtures.filter((f) => f.placed).forEach((f) => out.push({ kind: 'fixture', id: f.key, x: f.placed.x, y: f.placed.y }));
    }
    if (editSound || all) {
      snd.items.forEach((it) => out.push({ kind: 'sitem', id: it.id, x: it.x, y: it.y }));
    }
    if (props.editUtil && props.showUtil) {
      snd.cables.forEach((c) => out.push({ kind: 'cable', id: c.id, pts: c.points }));
      (project.util.items || []).forEach((u) => out.push({ kind: 'uitem', id: u.id, x: u.x, y: u.y }));
    }
    if (editLed || all) {
      led.walls.forEach((w) => out.push({ kind: 'wall', id: w.id, x: w.x, y: w.y }));
      led.screens.forEach((t) => out.push({ kind: 'screen', id: t.id, x: t.x, y: t.y }));
    }
    return out;
  }
  function finishBox(b) {
    const x0 = Math.min(b.x0, b.x1), x1 = Math.max(b.x0, b.x1), y0 = Math.min(b.y0, b.y1), y1 = Math.max(b.y0, b.y1);
    const tiny = (x1 - x0) < view.w / 300 && (y1 - y0) < view.w / 300;
    if (tiny) { onSelect(null); if (onMulti) onMulti([]); return; }
    const inside = (q) => q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1;
    let list = candidates().filter((c) => (c.pts ? c.pts.every(inside) : inside(c))).map(({ kind, id }) => ({ kind, id }));
    // touching one light of a group selects the whole group
    const seen = new Set(list.map((m) => m.kind + ':' + m.id));
    list.slice().forEach((m) => (groupOf(m) || []).forEach((g) => { if (!seen.has(g.kind + ':' + g.id)) { seen.add(g.kind + ':' + g.id); list.push(g); } }));
    list = list.filter((m) => m.kind !== 'fixture' || fixtures.some((f) => f.key === m.id && f.placed));
    if (list.length === 1) { if (onMulti) onMulti([]); onSelect(list[0]); }
    else { onSelect(null); if (onMulti) onMulti(list); }
  }
  function move(e) {
    const p = toM(e);
    onCursor(p);
    if (props.traceDraft) setHoverPt(p);
    if (longPress.current && Math.hypot(e.clientX - longPress.current.x, e.clientY - longPress.current.y) > 8) { clearTimeout(longPress.current.t); longPress.current = null; }
    const prev = pointers.current.get(e.pointerId);
    if (prev) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, px: prev.x, py: prev.y });
    const a = action.current;
    if (!a) return;
    if (a.type === 'pinch' && pointers.current.size === 2) {
      const [p1, p2] = [...pointers.current.values()];
      const before = Math.hypot((p1.px ?? p1.x) - (p2.px ?? p2.x), (p1.py ?? p1.y) - (p2.py ?? p2.y));
      const now = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      const r = svg.current.getBoundingClientRect();
      const k = view.w / r.width;
      // two fingers: move with the middle point, zoom with the spread
      const mdx = ((p1.x - (p1.px ?? p1.x)) + (p2.x - (p2.px ?? p2.x))) / 2, mdy = ((p1.y - (p1.py ?? p1.y)) + (p2.y - (p2.py ?? p2.y))) / 2;
      if (mdx || mdy) setView((c) => ({ ...c, x: c.x - mdx * k, y: c.y - mdy * k }));
      if (before > 0 && now > 0) {
        const cx = (p1.x + p2.x) / 2, cy = (p1.y + p2.y) / 2;
        zoomAt({ x: view.x + ((cx - r.left) / r.width) * view.w, y: view.y + ((cy - r.top) / r.height) * vh }, before / now);
      }
    } else if (a.type === 'box') {
      setBox({ x0: a.x0, y0: a.y0, x1: p.x, y1: p.y });
    } else if (a.type === 'group') {
      const dx = snap(p.x - a.sx), dy = snap(p.y - a.sy);
      if (dx || dy || a.moved) { a.moved = true; onGroupMove(dx, dy); }
    } else if (a.type === 'pan') {
      const r = svg.current.getBoundingClientRect();
      const k = a.view.w / r.width;
      setView({ ...a.view, x: a.view.x - (e.clientX - a.sx) * k, y: a.view.y - (e.clientY - a.sy) * k });
    } else if (a.type === 'drag') {
      a.moved = true;
      let nx = snap(p.x + a.dx), ny = snap(p.y + a.dy);
      const me = GUIDE_KINDS.has(a.target.kind) && !e.altKey ? boxOfTarget(a.target) : null;
      if (me) { // smart guides: line up with other things (hold Alt to place freely)
        const r = svg.current.getBoundingClientRect();
        const res = smartSnap({ ...me, x: p.x + a.dx, y: p.y + a.dy }, guideBoxes(a.target), { centreX: centreLine(), tol: (10 / r.width) * view.w });
        if (res.guides.length) { nx = res.guides.some((g) => g.dir === 'v' || (g.dir === 'gap' && g.axis === 'x') || g.kind === 'mirror') ? res.x : nx; ny = res.guides.some((g) => g.dir === 'h' || (g.dir === 'gap' && g.axis === 'y')) ? res.y : ny; }
        setGuides(res.guides);
      }
      onMove(a.target, nx, ny);
    }
  }
  function up(e) {
    pointers.current.delete(e.pointerId);
    if (longPress.current) { clearTimeout(longPress.current.t); longPress.current = null; }
    const a = action.current;
    if (a && a.type === 'drag' && a.moved) onCommit(a.target);
    if (guides.length) setGuides([]);
    if (a && a.type === 'group' && a.moved && onGroupEnd) onGroupEnd();
    if (a && a.type === 'box' && box) finishBox(box);
    if (a && a.type === 'box') setBox(null);
    if (pointers.current.size === 0) action.current = null;
  }

  const poly = roomPolygon(v);
  const st = stageRect(v);
  const show = { ...emptyShow(), ...(lx.show || {}) };
  const beams = !showLight ? [] : (() => {
    const list = fixtures.filter(isLit).map((f) => ({ f, ...beamOf(f, show.state, v) }));
    const n = list.length || 1;
    const c = { x: list.reduce((t, b) => t + b.ax, 0) / n, y: list.reduce((t, b) => t + b.ay, 0) / n };
    const plan = movePlan(list, show);
    return list.map((b, i) => {
      const m = showTime !== null && showTime !== undefined ? moveAim(plan[i].move, showTime, plan[i].i, plan[i].n, { x: b.ax, y: b.ay }, plan[i].c) : { x: b.ax, y: b.ay };
      // aimed up: in the plan the beam reaches where it hits the ceiling or a wall
      const hh = hangHeight(b.f, lx.trusses);
      const room = { w: Number(v.width) || 30, l: Number(v.length) || 20, c: Number((props.project.view3d && props.project.view3d.wallH) || 6) };
      const outside = m.x < 0 || m.x > room.w || m.y < 0 || m.y > room.l; // light never leaves the room: stop at the wall
      const e = b.az !== undefined ? beamEnd(b.f.placed.x, b.f.placed.y, hh, m.x, m.y, b.az, room) : outside ? beamEnd(b.f.placed.x, b.f.placed.y, hh, m.x, m.y, 0.06, room) : null;
      const full = { ...b, key: b.f.key, fx: b.f.placed.x, fy: b.f.placed.y, mx: e ? e.x : m.x, my: e ? e.y : m.y, up: !!e };
      return { ...full, draw: beamShapes(full, b.f, showTime || 0, hangHeight(b.f, lx.trusses)) };
    });
  })();
  const fs = Math.max(0.25, Math.min(0.6, view.w / 70));
  // lights close together on a truss: every other label goes above the light so labels don't overlap
  const labelUp = (() => {
    const up = new Set(), below = [];
    fixtures.filter((f) => f.placed).sort((a, b) => a.placed.x - b.placed.x || a.placed.y - b.placed.y).forEach((f) => {
      const p = f.placed;
      if (below.some((q) => Math.abs(q.x - p.x) < 0.95 && Math.abs(q.y - p.y) < 0.6)) up.add(f.key); else below.push(p);
    });
    return up;
  })();
  const multiSet = new Set(multi.map((m) => m.kind + ':' + m.id));
  const isSel = (kind, id) => (sel && sel.kind === kind && sel.id === id) || multiSet.has(kind + ':' + id);
  const lineW = view.w / 600;
  const gs = appSet.grid.size || 1;
  const stageH = Number((project.view3d && project.view3d.stageH) ?? 1);

  const svgEl = (
      <svg ref={svg} className="plot" xmlns="http://www.w3.org/2000/svg" viewBox={`${view.x} ${view.y} ${view.w} ${vh}`} {...(exportView ? { width: exportView.px, height: Math.round((exportView.px * vh) / view.w), fontFamily: 'Inter, Helvetica, Arial, sans-serif' } : {})} onPointerDown={(e) => down(e, null)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => onCursor(null)} onContextMenu={(e) => e.preventDefault()} onDragOver={(e) => { if (props.dragType && e.dataTransfer.types.includes(props.dragType)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }} onDrop={(e) => { if (!props.onLibDrop || !props.dragType) return; const raw = e.dataTransfer.getData(props.dragType); if (!raw) return; e.preventDefault(); let d = null; try { d = JSON.parse(raw); } catch { return; } const m = toM(e); props.onLibDrop(d, m.x, m.y); }} role="img" aria-label="Venue plot">
        <defs>
          <pattern id="g1" width={gs} height={gs} patternUnits="userSpaceOnUse"><path d={`M${gs} 0H0V${gs}`} fill="none" stroke="#EEF0F3" strokeWidth={0.03 * Math.min(1, gs * 2)} /></pattern>
          <pattern id="g5" width={gs * 5} height={gs * 5} patternUnits="userSpaceOnUse"><rect width={gs * 5} height={gs * 5} fill="url(#g1)" /><path d={`M${gs * 5} 0H0V${gs * 5}`} fill="none" stroke="#DDE2E8" strokeWidth="0.05" /></pattern>
        </defs>
        <rect x={view.x - 1} y={view.y - 1} width={view.w + 2} height={vh + 2} fill="#FFFFFF" />
        {appSet.grid.show && <rect x={-200} y={-200} width={400 + v.width} height={400 + v.length} fill="url(#g5)" />}

        {/* Venue */}
        <g {...fd('venue', dimVenue ? 0.45 : 1)}>
          <polygon points={poly.map((p) => p.join(',')).join(' ')} fill="#FBFCFD" stroke="#1B2430" strokeWidth={0.15} />
          {!exportView && v.underlay && v.underlay.show !== false && <image href={v.underlay.src} x={v.underlay.x} y={v.underlay.y} width={v.underlay.w} height={v.underlay.h} opacity={v.underlay.opacity ?? 0.5} preserveAspectRatio="none" pointerEvents="none" />}
          <text x={v.width / 2} y={-0.6} fontSize={fs} textAnchor="middle" fill="#6B7685">{v.width} m</text>
          <text x={-0.6} y={v.length / 2} fontSize={fs} textAnchor="middle" fill="#6B7685" transform={`rotate(-90 ${-0.6} ${v.length / 2})`}>{v.length} m</text>
          {st && (
            <g style={{ cursor: editVenue ? 'move' : 'default' }} transform={st.rot ? `rotate(${st.rot} ${st.cx} ${st.cy})` : undefined}>
              {stageParts(v).map((pt, k) => {
                // drag the stage to move it; drag the runway to slide it along the stage front
                const tg = { kind: 'stage', id: pt.runway ? 'runway' : 'stage' };
                const on = isSel('stage', 'stage') || isSel('stage', 'runway');
                const pd = (e) => (editVenue ? down(e, tg) : null);
                return pt.type === 'circle'
                  ? <circle key={k} cx={pt.cx} cy={pt.cy} r={pt.r} fill="#F1F3F6" stroke={on ? '#1F5FD6' : '#1B2430'} strokeWidth={on ? 0.16 : 0.08} onPointerDown={pd} />
                  : <rect key={k} x={pt.x} y={pt.y} width={pt.w} height={pt.h} fill="#F1F3F6" stroke={on ? '#1F5FD6' : '#1B2430'} strokeWidth={on ? 0.16 : 0.08} onPointerDown={pd} />;
              })}
              <text x={st.x + st.w / 2} y={st.y + (v.stage.shape === 'round' ? st.w / 2 : st.h / 2) + fs / 3} fontSize={fs} textAnchor="middle" fill="#98A2B3" fontWeight="700" pointerEvents="none">STAGE{appSet.dims && !exportView ? '' : ` ${st.w} × ${st.h} m`}</text>
              {appSet.dims && <StageDims v={v} st={st} fs={fs} stageH={stageH} />}
              <StageLabels st={st} fs={fs} round={v.stage.shape === 'round'} />
            </g>
          )}
          <Seating seating={seating} isSel={isSel} editable={editVenue && seating && seating.manual} onDown={(e, id) => down(e, { kind: 'table', id })} />
          {[...project.items].sort((a, b) => (itemType(a.type).shape === 'room' ? 0 : 1) - (itemType(b.type).shape === 'room' ? 0 : 1)).map((it) => { const ed = props.canEditItem ? props.canEditItem(it) : editVenue; return <Item key={it.id} it={it} fs={fs} on={isSel('item', it.id)} dims={appSet.dims} stageH={stageH} editable={ed} onDown={(e) => (ed ? down(e, { kind: 'item', id: it.id }) : null)} />; })}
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

        {/* SHOW LIGHT: darken the room, then every beam and its spot */}
        {showLight && (
          <g pointerEvents="none">
            <rect x={view.x - 1} y={view.y - 1} width={view.w + 2} height={vh + 2} fill="#04060C" opacity={0.86} />
            <polygon points={poly.map((q) => q.join(',')).join(' ')} fill="none" stroke="#3A4558" strokeWidth={0.12} />
            {st && <rect x={st.x} y={st.y} width={st.w} height={st.h} transform={st.rot ? `rotate(${st.rot} ${st.cx} ${st.cy})` : undefined} fill="none" stroke="#2C3546" strokeWidth={0.06} />}
            <defs>
              <mask id="gobo-dots" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="#000" />{GOBO_DOTS.map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r={0.085} fill="#fff" />)}</mask>
              <mask id="gobo-breakup" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="#000" /><path d={GOBO_BREAKUP} fill="#fff" fillRule="evenodd" /></mask>
              {Object.entries(GOBO_SHAPES).map(([gid, d]) => <mask key={gid} id={`gobo-${gid}`} maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="#000" /><path d={d} fill="#fff" fillRule="evenodd" /></mask>)}
              {lx.show && lx.show.logoGobo && <mask id="gobo-logo" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="#000" /><image href={lx.show.logoGobo.data} x="0" y="0" width="1" height="1" preserveAspectRatio="none" /></mask>}
              <mask id="gobo-stripes" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="#000" />{[0.08, 0.28, 0.48, 0.68, 0.88].map((x) => <rect key={x} x={x - 0.06} y={0} width={0.11} height={1} fill="#fff" />)}</mask>
              {beams.map((b) => {
                const id = b.key.replace(/[^\w-]/g, '_');
                const a = Math.max(0, Math.min(1, b.intensity / 100));
                return (
                  <g key={id}>
                    <linearGradient id={'bm-' + id} gradientUnits="userSpaceOnUse" x1={b.fx} y1={b.fy} x2={b.mx} y2={b.my}>
                      <stop offset="0" stopColor={b.color} stopOpacity={0.6 * a} /><stop offset="1" stopColor={b.color} stopOpacity={0.1 * a} />
                    </linearGradient>
                    <radialGradient id={'sp-' + id}>
                      <stop offset="0" stopColor={b.color} stopOpacity={0.85 * a} /><stop offset="0.55" stopColor={b.color} stopOpacity={0.55 * a} /><stop offset="1" stopColor={b.color} stopOpacity={0} />
                    </radialGradient>
                  </g>
                );
              })}
            </defs>
            <clipPath id="sl-clip"><polygon points={poly.map((q) => q.join(',')).join(' ')} /></clipPath>
            <g style={{ mixBlendMode: 'screen' }} clipPath="url(#sl-clip)">
              {beams.map((b) => {
                const id = b.key.replace(/[^\w-]/g, '_');
                return (
                  <g key={b.key}>
                    {b.draw.shapes.map((sh, i) => {
                      if (sh.kind === 'strip') {
                        return (
                          <g key={i}>
                            <linearGradient id={`st-${id}`} gradientUnits="userSpaceOnUse" x1={sh.x0} y1={sh.y0} x2={sh.x1} y2={sh.y1}>
                              <stop offset="0" stopColor={b.color} stopOpacity={0.55 * Math.min(1, b.intensity / 100)} /><stop offset="1" stopColor={b.color} stopOpacity={0} />
                            </linearGradient>
                            <polygon points={sh.pts.map((q) => `${q.x},${q.y}`).join(' ')} fill={`url(#st-${id})`} />
                          </g>
                        );
                      }
                      if (sh.kind === 'cone') {
                        const d = Math.hypot(sh.x1 - sh.x0, sh.y1 - sh.y0) || 0.001;
                        const nx = -(sh.y1 - sh.y0) / d, ny = (sh.x1 - sh.x0) / d;
                        const w0 = sh.w0 ?? 0.09;
                        const path = `M${sh.x0 + nx * w0} ${sh.y0 + ny * w0} L${sh.x1 + nx * sh.r} ${sh.y1 + ny * sh.r} L${sh.x1 - nx * sh.r} ${sh.y1 - ny * sh.r} L${sh.x0 - nx * w0} ${sh.y0 - ny * w0} Z`;
                        return <path key={i} d={path} fill={`url(#bm-${id})`} opacity={sh.faint ? 0.35 : sh.hard ? 0.9 : 0.6} />;
                      }
                      return (
                        <circle key={i} cx={sh.x} cy={sh.y} r={sh.soft ? sh.r * 1.15 : sh.r} fill={`url(#sp-${id})`} opacity={sh.soft ? 0.7 : 0.95}
                          transform={sh.rot ? `rotate(${(sh.rot * 180) / Math.PI} ${sh.x} ${sh.y})` : undefined}
                          mask={sh.gobo && sh.gobo !== 'open' ? `url(#gobo-${sh.gobo})` : undefined} />
                      );
                    })}
                  </g>
                );
              })}
            </g>
          </g>
        )}

        {/* LX: trusses then fixtures */}
        {/* centre line (CL) through the middle of the stage, as on a standard light plot */}
        {st && <CentreLine st={st} L={v.length} fs={fs} dark={showLight} />}
        <g {...fd('lx', dimLx ? 0.3 : 1)}>
          {lx.trusses.map((t) => <TrussShape key={t.id} t={t} dark={showLight} on={isSel('truss', t.id)} fs={fs} editable={editLx} onDown={(e) => (editLx ? down(e, { kind: 'truss', id: t.id }) : null)} />)}

          {fixtures.filter((f) => f.placed).map((f) => {
            const pl = f.placed, on = isSel('fixture', f.key), up = labelUp.has(f.key);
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
                    <text x={pl.x} y={up ? pl.y - 0.72 : pl.y + 0.6} fontSize={0.19} fill={showLight ? '#E4E7EC' : '#1B2430'}>{f.name}</text>
                    <text x={pl.x} y={up ? pl.y - 0.5 : pl.y + 0.82} fontSize={0.19} fill={bad ? '#F97066' : showLight ? '#8FB4FF' : '#1F5FD6'}>{addrLabel(r)}</text>
                  </g>
                )}
              </g>
            );
          })}
        </g>

        {/* LED / Video: walls and screens */}
        <g {...fd('led', dimLed ? (showLight ? 0.12 : 0.3) : 1)}>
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
                  {appSet.dims && <><Dim x1={-W / 2} y1={0.75} x2={W / 2} y2={0.75} text={`W ${sp.widthM} m`} fs={fs * 0.8} color="#7A5AF8" /><text y={0.75 + fs * 1.6} fontSize={fs * 0.8} textAnchor="middle" fill="#7A5AF8" pointerEvents="none">H {sp.heightM} m{Number(w.elev) > 0 ? ` · bottom at ${w.elev} m` : ''}</text></>}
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
        <g {...fd('sound', dimSound ? (showLight ? 0.12 : 0.3) : 1)}>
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

        {showLight && editLx && !exportView && appSet.aimDots !== false && beams.map((b) => {
          const on = isSel('fixture', b.key);
          if (showTime !== null && showTime !== undefined) {
            return <circle key={'aim-' + b.key} cx={b.mx} cy={b.my} r={0.12} fill={b.color} stroke="#FFFFFF" strokeWidth={0.03} pointerEvents="none" />;
          }
          return (
            <g key={'aim-' + b.key} onPointerDown={(e) => down(e, { kind: 'aim', id: b.key })} style={{ cursor: 'move' }}>
              {on && <line x1={b.fx} y1={b.fy} x2={b.ax} y2={b.ay} stroke="#FFFFFF" strokeWidth={0.03} strokeDasharray="0.15 0.12" opacity={0.7} pointerEvents="none" />}
              <circle cx={b.ax} cy={b.ay} r={0.5} fill="transparent" />
              <circle cx={b.ax} cy={b.ay} r={on ? 0.2 : 0.14} fill={b.color} stroke={on ? '#1F5FD6' : '#FFFFFF'} strokeWidth={on ? 0.07 : 0.04} />
              <path d={`M${b.ax - 0.3} ${b.ay}H${b.ax + 0.3}M${b.ax} ${b.ay - 0.3}V${b.ay + 0.3}`} stroke="#FFFFFF" strokeWidth={0.03} pointerEvents="none" />
            </g>
          );
        })}
        <Selection sel={sel} project={project} lineW={lineW} viewW={view.w} />
        {multi.filter((m) => m.kind === 'item').map((m) => <Selection key={m.id} sel={m} project={project} lineW={lineW} viewW={view.w} />)}
        {!exportView && plotGroups.map((g) => {
          const pts = g.members.map((m) => {
            if (m.kind === 'fixture') { const f = fixtures.find((z) => z.key === m.id); return f && f.placed ? [f.placed.x, f.placed.y] : null; }
            if (m.kind === 'truss') { const t = lx.trusses.find((z) => z.id === m.id); if (!t) return null; const c = trussMid(t); return [c.x, c.y]; }
            return null;
          }).filter(Boolean);
          if (pts.length < 2) return null;
          const on = g.members.every((m) => multiSet.has(m.kind + ':' + m.id));
          const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
          const x0 = Math.min(...xs) - 0.7, y0 = Math.min(...ys) - 0.7, x1 = Math.max(...xs) + 0.7, y1 = Math.max(...ys) + 1.1;
          return (
            <g key={g.id} pointerEvents="none" opacity={on ? 1 : 0.55}>
              <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} rx={0.2} fill="none" stroke="#7A5AF8" strokeWidth={on ? lineW * 1.6 : lineW} strokeDasharray={on ? undefined : `${view.w / 160} ${view.w / 220}`} />
              <text x={x0 + 0.1} y={y0 - 0.12} fontSize={Math.max(0.22, view.w / 110)} fill="#7A5AF8" fontWeight={700}>🔗 {g.name}</text>
            </g>
          );
        })}
        {project.pixel && project.pixel.strips && project.pixel.strips.length > 0 && (!exportView || props.showPixel) && (
          <PixelLayer fade={fd('pixel').opacity} strips={project.pixel.strips} ctx={props.pixelCtx || {}} animate={!!props.editPixel || (props.pixelCtx && props.pixelCtx.songT !== undefined)} dim={!props.editPixel} selId={props.pixSel} lineW={lineW}
            onDown={props.editPixel ? (e, id) => { if (props.onPixSel) props.onPixSel(id); down(e, { kind: 'pstrip', id }); } : null}
            onPointDown={props.editPixel ? (e, id) => { e.stopPropagation(); down(e, { kind: 'ppoint', id }); } : null} />
        )}
        {props.pixelDraft && props.pixelDraft.length > 0 && (
          <g pointerEvents="none">
            <polyline points={props.pixelDraft.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke="#E5348A" strokeWidth={lineW * 3} />
            {props.pixelDraft.map((q, i) => <circle key={i} cx={q.x} cy={q.y} r={lineW * 5} fill="#E5348A" />)}
          </g>
        )}
        {guides.map((g, i) => g.dir === 'gap'
          ? <g key={i} stroke="#E5348A" strokeWidth={lineW * 1.6} pointerEvents="none">{g.axis === 'x'
            ? <><path d={`M${g.a} ${g.at}H${g.b}M${g.c} ${g.at}H${g.d}`} /><path d={`M${g.a} ${g.at - view.w / 160}v${view.w / 80}M${g.b} ${g.at - view.w / 160}v${view.w / 80}M${g.c} ${g.at - view.w / 160}v${view.w / 80}M${g.d} ${g.at - view.w / 160}v${view.w / 80}`} /></>
            : <><path d={`M${g.at} ${g.a}V${g.b}M${g.at} ${g.c}V${g.d}`} /><path d={`M${g.at - view.w / 160} ${g.a}h${view.w / 80}M${g.at - view.w / 160} ${g.b}h${view.w / 80}M${g.at - view.w / 160} ${g.c}h${view.w / 80}M${g.at - view.w / 160} ${g.d}h${view.w / 80}`} /></>}</g>
          : <path key={i} d={g.dir === 'v' ? `M${g.at} ${g.from}V${g.to}` : `M${g.from} ${g.at}H${g.to}`} stroke="#E5348A" strokeWidth={lineW * 1.4} strokeDasharray={g.kind === 'align' ? undefined : `${view.w / 120} ${view.w / 200}`} pointerEvents="none" />)}
        {box && <rect x={Math.min(box.x0, box.x1)} y={Math.min(box.y0, box.y1)} width={Math.abs(box.x1 - box.x0)} height={Math.abs(box.y1 - box.y0)} fill="rgba(31,95,214,0.08)" stroke="#1F5FD6" strokeWidth={lineW} strokeDasharray={`${view.w / 150} ${view.w / 250}`} pointerEvents="none" />}
        {/* Utilities: cable runs, power, rigging, crew, safety (hidden in LX / SX / LED) */}
        {props.showUtil && (
          <g {...fd('util')}>
          {snd.cables.map((c) => {
              const on = isSel('cable', c.id);
              const mid = c.points[Math.floor((c.points.length - 1) / 2)];
              return (
                <g key={c.id} onPointerDown={(e) => (props.editUtil ? down(e, { kind: 'cable', id: c.id }) : null)} style={{ cursor: props.editUtil ? 'pointer' : 'default' }}>
                  <polyline points={c.points.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke={on ? '#1F5FD6' : cableColor(c.type)} strokeWidth={0.1} strokeDasharray="0.4 0.25" />
                  <polyline points={c.points.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke="transparent" strokeWidth={0.8} />
                  <text x={mid.x + 0.3} y={mid.y - 0.25} fontSize={fs * 0.75} fill={cableColor(c.type)} fontWeight="700" pointerEvents="none">{c.name} · {c.len} m</text>
                </g>
              );
            })}
            {(project.util.items || []).map((it) => {
              const T = utilType(it.type), on = isSel('uitem', it.id);
              const w = it.w, h = it.h, ang = Number(it.rot) || 0;
              const ceiling = T.z === 'ceiling';
              return (
                <g key={it.id} onPointerDown={(e) => (props.editUtil ? down(e, { kind: 'uitem', id: it.id }) : null)} style={{ cursor: props.editUtil ? 'grab' : 'default' }}>
                  <g transform={`rotate(${ang} ${it.x} ${it.y})`}>
                  {T.id === 'exit'
                    ? <rect x={it.x - w / 2} y={it.y - h / 2} width={w} height={h} fill="#D1FADF" stroke={on ? '#1F5FD6' : T.color} strokeWidth={0.08} strokeDasharray="0.3 0.2" />
                    : ceiling ? <circle cx={it.x} cy={it.y} r={Math.max(w, h) / 2} fill="#FFFFFF" stroke={on ? '#1F5FD6' : T.color} strokeWidth={0.08} />
                      : <rect x={it.x - w / 2} y={it.y - h / 2} width={w} height={h} fill={T.color} fillOpacity={T.id === 'ramp' || T.id === 'tray' ? 0.55 : 0.9} stroke={on ? '#1F5FD6' : '#1B2430'} strokeWidth={on ? 0.08 : 0.03} />}
                  {ceiling && <path d={`M${it.x - 0.14} ${it.y - 0.14}L${it.x + 0.14} ${it.y + 0.14}M${it.x + 0.14} ${it.y - 0.14}L${it.x - 0.14} ${it.y + 0.14}`} stroke={T.color} strokeWidth={0.05} />}
                  <rect x={it.x - Math.max(w, 0.8) / 2} y={it.y - Math.max(h, 0.8) / 2} width={Math.max(w, 0.8)} height={Math.max(h, 0.8)} fill="transparent" />
                  </g>
                  <text x={it.x} y={it.y - Math.max(w, h, 0.5) / 2 - 0.15} fontSize={fs * 0.7} textAnchor="middle" fill={on ? '#1F5FD6' : T.color} fontWeight="700" pointerEvents="none">{it.name}{it.amps ? ` · ${it.amps}A` : it.kg ? ` · ${it.kg}kg` : ''}</text>
                </g>
              );
            })}
          </g>
        )}
        {props.traceDraft && <TraceDraft d={props.traceDraft} cur={hoverPt} fs={fs} lw={lineW} />}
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

// Gobo shapes (0..1 box, inside the round spot)
const GOBO_DOTS = [[0.5, 0.5], [0.5, 0.22], [0.5, 0.78], [0.26, 0.36], [0.74, 0.36], [0.26, 0.64], [0.74, 0.64]];
const GOBO_BREAKUP = 'M0.2 0.3 Q0.3 0.12 0.45 0.25 T0.62 0.18 Q0.8 0.25 0.7 0.42 T0.84 0.6 Q0.78 0.82 0.6 0.74 T0.38 0.84 Q0.18 0.78 0.28 0.6 T0.14 0.44 Z M0.42 0.42 Q0.5 0.36 0.56 0.46 T0.5 0.58 Q0.4 0.56 0.42 0.42 Z';

// Centre line: long dash – short dash through the middle of the stage, to the back of the room, marked CL
function CentreLine({ st, L, fs, dark }) {
  const col = dark ? 'rgba(228,231,236,.55)' : '#7A8699';
  const len = Math.max(2, L - st.y + 1);
  return (
    <g pointerEvents="none" transform={st.rot ? `rotate(${st.rot} ${st.cx} ${st.cy})` : undefined}>
      <line x1={st.cx} y1={st.y} x2={st.cx} y2={st.y + len} stroke={col} strokeWidth={0.04} strokeDasharray="0.9 0.25 0.2 0.25" />
      <text x={st.cx} y={st.y + len + fs * 0.9} fontSize={fs * 0.7} fill={col} fontWeight="700" textAnchor="middle">CL</text>
    </g>
  );
}

// One truss on the plan: straight (any angle), goalpost (with its two towers), tower, or circle.
function TrussShape({ t, on, fs, editable, onDown, dark = false }) {
  const k = trussKind(t);
  const stroke = on ? '#1F5FD6' : '#1B2430', lace = on ? '#1F5FD6' : '#8A94A3', fill = on ? '#D6E3FA' : '#FFFFFF';
  const ink = on ? (dark ? '#8FB4FF' : '#1F5FD6') : dark ? '#E4E7EC' : '#3C4757';
  // position name and its trim height (height to the truss), as a light plot labels each hanging position
  const trim = Number(t.trim);
  const name = `${t.name.toUpperCase()}${Number.isFinite(trim) && trim > 0 ? ` · ${k === 'tower' ? 'H' : 'TRIM'} ${trim} M` : ''}`;
  const label = <text fontSize={fs * 0.85} fill={ink} fontWeight="700" pointerEvents="none"
    {...(k === 'circle' ? { x: t.x, y: t.y - t.len / 2 - 0.4, textAnchor: 'middle' } : k === 'tower' ? { x: t.x + 0.5, y: t.y + fs / 3 } : {})}>{name}</text>;
  if (k === 'tower') {
    return (
      <g onPointerDown={onDown} style={{ cursor: editable ? 'grab' : 'default' }}>
        <rect x={t.x - 0.5} y={t.y - 0.5} width={1} height={1} fill="none" stroke={lace} strokeWidth={0.03} strokeDasharray="0.12 0.08" />
        <rect x={t.x - 0.2} y={t.y - 0.2} width={0.4} height={0.4} fill={fill} stroke={stroke} strokeWidth={0.05} />
        <path d={`M${t.x - 0.2} ${t.y - 0.2}L${t.x + 0.2} ${t.y + 0.2}M${t.x + 0.2} ${t.y - 0.2}L${t.x - 0.2} ${t.y + 0.2}`} stroke={lace} strokeWidth={0.03} />
        <rect x={t.x - 0.6} y={t.y - 0.6} width={1.2} height={1.2} fill="transparent" />
        {label}
      </g>
    );
  }
  if (k === 'circle') {
    const R = t.len / 2, n = Math.max(8, Math.round((Math.PI * t.len) / 0.5));
    let d = '';
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, r = R + (i % 2 ? 0.13 : -0.13); d += (i ? 'L' : 'M') + `${t.x + Math.cos(a) * r} ${t.y + Math.sin(a) * r}`; }
    return (
      <g onPointerDown={onDown} style={{ cursor: editable ? 'grab' : 'default' }}>
        <circle cx={t.x} cy={t.y} r={R} fill="none" stroke={on ? '#D6E3FA' : '#FFFFFF'} strokeWidth={0.3} />
        <circle cx={t.x} cy={t.y} r={R + 0.15} fill="none" stroke={stroke} strokeWidth={0.05} />
        <circle cx={t.x} cy={t.y} r={R - 0.15} fill="none" stroke={stroke} strokeWidth={0.05} />
        <path d={d} fill="none" stroke={lace} strokeWidth={0.025} />
        <circle cx={t.x} cy={t.y} r={R} fill="none" stroke="transparent" strokeWidth={1} />
        {label}
      </g>
    );
  }
  const n = Math.max(1, Math.round(t.len / 0.5));
  let zz = '';
  for (let i = 0; i <= n; i++) zz += (i ? 'L' : 'M') + `${(t.len * i) / n} ${i % 2 ? 0.13 : -0.13}`;
  const ang = trussAngle(t), flip = ang > 90 && ang < 270;
  return (
    <g onPointerDown={onDown} style={{ cursor: editable ? 'grab' : 'default' }}>
      <g transform={`translate(${t.x} ${t.y}) rotate(${ang})`}>
        <rect x={0} y={-0.15} width={t.len} height={0.3} fill={fill} stroke={stroke} strokeWidth={0.05} />
        <path d={zz} fill="none" stroke={lace} strokeWidth={0.025} />
        {k === 'goalpost' && [0, t.len].map((x) => <rect key={x} x={x - 0.35} y={-0.35} width={0.7} height={0.7} fill={fill} stroke={stroke} strokeWidth={0.05} />)}
        <rect x={0} y={-0.5} width={t.len} height={1} fill="transparent" />
        <text x={flip ? t.len / 2 : t.len + 0.3} y={flip ? -0.4 : fs / 3} fontSize={fs * 0.85} textAnchor={flip ? 'middle' : 'start'} fill={ink} fontWeight="700" pointerEvents="none" transform={flip ? `rotate(180 ${t.len / 2} ${-0.4 - fs / 3})` : undefined}>{name}</text>
      </g>
    </g>
  );
}

function Selection({ sel, project, lineW, viewW }) {
  if (!sel || sel.kind !== 'item') return null;
  const it = project.items.find((i) => i.id === sel.id);
  if (!it) return null;
  return <rect transform={`rotate(${Number(it.rot) || 0} ${it.x} ${it.y})`} x={it.x - it.w / 2 - 0.15} y={it.y - it.h / 2 - 0.15} width={it.w + 0.3} height={it.h + 0.3} fill="none" stroke="#1F5FD6" strokeWidth={lineW} strokeDasharray={`${viewW / 150} ${viewW / 250}`} pointerEvents="none" />;
}

function Seating({ seating, isSel = () => false, editable, onDown }) {
  if (!seating || !seating.units.length) return null;
  const k = seating.kind, both = (seating.sides || 1) > 1;
  // Every table / chair with its own size and turn; hand-edited ones can be clicked and dragged.
  return (
    <g>
      {seating.units.map((u, i) => {
        const on = !!u.id && isSel('table', u.id), s = u.size ?? seating.size, dep = u.depth ?? seating.depth ?? s;
        const stroke = on ? '#1F5FD6' : '#A9B2BF', sw = on ? 0.1 : 0.05;
        let shape;
        if (k === 'round' || k === 'high') shape = <><circle r={s / 2} fill="#FFFFFF" stroke={stroke} strokeWidth={sw} />{seating.arc && <path d={`M${-s / 2 - 0.2} 0.1A${s / 2 + 0.2} ${s / 2 + 0.2} 0 0 0 ${s / 2 + 0.2} 0.1`} fill="none" stroke="#C3CAD4" strokeWidth={0.16} />}</>;
        else if (k === 'chair') shape = <rect x={-s / 2} y={-s / 2} width={s} height={s} fill={on ? '#9DB8EA' : '#C3CAD4'} stroke={on ? stroke : 'none'} strokeWidth={sw} />;
        else shape = <><rect x={-s / 2} y={-dep / 2} width={s} height={dep} fill="#FFFFFF" stroke={stroke} strokeWidth={sw} /><path d={`M${-s / 2 + 0.15} ${dep / 2 + 0.25}H${s / 2 - 0.15}`} stroke="#C3CAD4" strokeWidth={0.18} />{both && <path d={`M${-s / 2 + 0.15} ${-dep / 2 - 0.25}H${s / 2 - 0.15}`} stroke="#C3CAD4" strokeWidth={0.18} />}</>;
        return (
          <g key={u.id || i} transform={`translate(${u.x} ${u.y}) rotate(${u.rot || 0})`} onPointerDown={editable && u.id ? (e) => onDown(e, u.id) : undefined} style={{ cursor: editable ? 'grab' : 'default' }}>
            {shape}
            {k === 'round' && seating.manual && <text y={0.12} fontSize={0.34} textAnchor="middle" fill="#98A2B3" pointerEvents="none">{u.seats}</text>}
          </g>
        );
      })}
    </g>
  );
}

function Item({ it, fs, editable, onDown, on, dims, stageH }) {
  const t = itemType(it.type);
  const b = itemBox(it); // footprint after turning (for label placement)
  const W = it.w, H = it.h, ang = Number(it.rot) || 0;
  const x = -W / 2, y = -H / 2; // drawn in the item's own frame, then turned
  const label = it.name || t.label;
  const stroke = on ? '#1F5FD6' : t.stroke;
  let shape;
  switch (t.shape) {
    case 'circle': shape = <circle cx={0} cy={0} r={W / 2} fill={t.fill} stroke={stroke} strokeWidth={0.06} />; break;
    case 'smoke': shape = (<g><circle r={W / 2} fill="#FFFFFF" stroke={t.stroke} strokeWidth={0.07} /><circle r={0.08} fill={t.stroke} /><circle r={2} fill="none" stroke={t.stroke} strokeWidth={0.04} strokeDasharray="0.25 0.2" opacity="0.6" /></g>); break;
    case 'door': shape = (<g><rect x={-W / 2} y={-0.1} width={W} height={0.2} fill="#FFFFFF" /><path d={`M${-W / 2} 0 v${W} M${-W / 2} ${W} A${W} ${W} 0 0 0 ${W / 2} 0`} fill="none" stroke={t.stroke} strokeWidth={0.06} /><rect x={-W / 2} y={-0.3} width={W} height={W + 0.3} fill="transparent" /></g>); break;
    case 'area': shape = <rect x={x} y={y} width={W} height={H} fill={t.fill} stroke={stroke} strokeWidth={0.08} strokeDasharray="0.4 0.25" />; break;
    case 'text': shape = <rect x={x} y={y} width={W} height={H} fill="transparent" />; break;
    case 'room': // a space outside the ballroom (foyer): solid walls, floor colour
      shape = <rect x={x} y={y} width={W} height={H} fill={t.fill} stroke={on ? '#1F5FD6' : '#1B2430'} strokeWidth={0.15} />; break;
    case 'scaffold': { // frame with cross bracing, one bay every ~2 m along its width
      const bays = Math.max(1, Math.round(W / 2)), lines = [];
      for (let i = 0; i <= bays; i++) lines.push(`M${x + (W * i) / bays} ${y}v${H}`);
      for (let i = 0; i < bays; i++) lines.push(`M${x + (W * i) / bays} ${y}L${x + (W * (i + 1)) / bays} ${y + H}`);
      shape = <g><rect x={x} y={y} width={W} height={H} fill={t.fill} stroke={stroke} strokeWidth={on ? 0.1 : 0.06} /><path d={lines.join('')} stroke={stroke} strokeWidth={0.035} fill="none" /></g>;
      break;
    }
    case 'steps': {
      // treads across, arrow pointing up the steps (toward what they lead to)
      const n = 4;
      shape = (
        <g>
          <rect x={x} y={y} width={W} height={H} fill={t.fill} stroke={stroke} strokeWidth={0.06} />
          {Array.from({ length: n - 1 }, (_, i) => <path key={i} d={`M${x} ${y + (H * (i + 1)) / n}H${W / 2}`} stroke="#98A2B3" strokeWidth={0.04} />)}
          <path d={`M0 ${H / 2 - 0.12}V${-H / 2 + 0.15}M-0.15 ${-H / 2 + 0.32}L0 ${-H / 2 + 0.15}L0.15 ${-H / 2 + 0.32}`} fill="none" stroke="#3C4757" strokeWidth={0.06} />
        </g>
      );
      break;
    }
    case 'person': shape = <g><ellipse cx={0} cy={0} rx={W / 2} ry={H / 2.4} fill={t.fill} fillOpacity={0.35} stroke={stroke} strokeWidth={0.04} /><circle cx={0} cy={0.02} r={0.11} fill={t.fill} stroke={stroke} strokeWidth={0.03} /><path d={`M0 ${H / 2 - 0.02}l0 0.16`} stroke={stroke} strokeWidth={0.04} /></g>; break;
    case 'chair': shape = <g><rect x={x} y={y + 0.08} width={W} height={H - 0.08} rx={0.04} fill={t.fill} stroke={stroke} strokeWidth={0.03} /><rect x={x} y={y} width={W} height={0.07} fill={stroke} /></g>; break;
    case 'case': shape = <g><rect x={x} y={y} width={W} height={H} fill={t.fill} stroke={stroke} strokeWidth={on ? 0.08 : 0.05} />{[[x, y], [x + W, y], [x, y + H], [x + W, y + H]].map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r={0.04} fill="#D0D5DD" />)}</g>; break;
    case 'desk': shape = <g><rect x={x} y={y} width={W} height={H} fill={t.fill} stroke={stroke} strokeWidth={on ? 0.08 : 0.04} /><path d={Array.from({ length: 8 }, (_, i) => `M${x + (W * (i + 0.5)) / 8} ${y + H * 0.45}v${H * 0.4}`).join('')} stroke="#D0D5DD" strokeWidth={0.02} /><rect x={x + W * 0.3} y={y + 0.04} width={W * 0.4} height={H * 0.25} fill="#3A8DDE" /></g>; break;
    case 'camera': shape = <g><path d={`M0 0L${-W / 2} ${-H / 2}M0 0L${W / 2} ${-H / 2}M0 0L0 ${H / 2}`} stroke={stroke} strokeWidth={0.04} /><rect x={-0.08} y={-0.15} width={0.16} height={0.4} fill={t.fill} stroke={stroke} strokeWidth={0.03} /><path d={`M0 0.25l-0.12 0.3h0.24z`} fill={t.fill} opacity={0.6} /></g>; break;
    case 'kit': shape = <g>{[[0, 0.2, 0.28], [-0.3, -0.15, 0.18], [0.55, -0.15, 0.2], [-0.16, 0.12, 0.13], [0.16, 0.12, 0.14], [-0.62, -0.12, 0.18], [-0.55, 0.25, 0.22], [0.62, 0.2, 0.26]].map(([cx, cy, r], i) => <circle key={i} cx={cx} cy={-cy} r={r} fill={i > 4 ? '#E9C46A' : t.fill} fillOpacity={i > 4 ? 0.5 : 0.85} stroke={stroke} strokeWidth={0.02} />)}<circle cx={0} cy={0.6} r={0.17} fill="#1B2430" /></g>; break;
    case 'beam': shape = <rect x={x} y={y} width={W} height={H} fill="none" stroke={stroke} strokeWidth={0.06} strokeDasharray="0.3 0.2" />; break;
    default: shape = <rect x={x} y={y} width={W} height={H} fill={t.fill} stroke={stroke} strokeWidth={on ? 0.1 : 0.06} />;
  }
  const showName = t.shape === 'area' || t.shape === 'room' || t.shape === 'text' || it.name || (t.group !== 'building' && t.id !== 'steps');
  const big = t.shape === 'area' || t.shape === 'room' || t.shape === 'text';
  const deck = t.deck && it.type !== 'steps';
  const top = it.y - b.h / 2; // labels stay level and sit above the turned footprint
  const thin = t.id === 'drape' && b.w >= b.h;
  return (
    <g onPointerDown={onDown} style={{ cursor: editable ? 'grab' : 'default' }} className="item">
      <g transform={`translate(${it.x} ${it.y}) rotate(${ang})`}>
        {shape}
        <rect x={-Math.max(W, 0.9) / 2} y={-Math.max(H, 0.9) / 2} width={Math.max(W, 0.9)} height={Math.max(H, 0.9)} fill="transparent" />
      </g>
      {showName && <text x={it.x} y={big || deck ? it.y + fs / 3 : top - 0.2} fontSize={t.shape === 'text' ? fs * 1.2 : fs * (big ? 1 : 0.8)} textAnchor="middle" fill={t.shape === 'area' ? t.stroke : '#1B2430'} fontWeight="700" pointerEvents="none">{label.toUpperCase()}</text>}
      {dims && (t.id === 'scaffold' || t.id === 'drape') && <text x={thin ? it.x + b.w / 2 + 0.3 : it.x} y={thin ? it.y + fs * 0.25 : top - 0.2 - fs * 0.95} fontSize={fs * 0.65} textAnchor={thin ? 'start' : 'middle'} fill="#667085" pointerEvents="none">{t.id === 'drape' ? `${W} m` : `${W} × ${H} m`} · H {itemHeight(it, stageH)} m</text>}
      {dims && deck && <text x={it.x} y={it.y + fs * 1.4} fontSize={fs * 0.75} textAnchor="middle" fill="#667085" pointerEvents="none">{t.round ? `⌀ ${W} m` : `${W} × ${H} m`} · H {itemHeight(it, stageH)} m</text>}
    </g>
  );
}

// A size line with end ticks and its measurement in the middle (CAD style).
function Dim({ x1, y1, x2, y2, text, fs, color = '#475467' }) {
  const a = Math.atan2(y2 - y1, x2 - x1), nx = -Math.sin(a) * 0.18, ny = Math.cos(a) * 0.18;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, deg = (a * 180) / Math.PI;
  const flip = deg > 90 || deg < -90;
  return (
    <g pointerEvents="none" stroke={color} strokeWidth={0.04}>
      <path d={`M${x1} ${y1}L${x2} ${y2}M${x1 - nx} ${y1 - ny}L${x1 + nx} ${y1 + ny}M${x2 - nx} ${y2 - ny}L${x2 + nx} ${y2 + ny}`} fill="none" />
      <text x={mx} y={my} dy={-fs * 0.35} fontSize={fs} textAnchor="middle" fill={color} stroke="#FFFFFF" strokeWidth={fs * 0.25} paintOrder="stroke" fontWeight="700" transform={`rotate(${flip ? deg + 180 : deg} ${mx} ${my})`}>{text}</text>
    </g>
  );
}

// Stage areas: US (back), DS (front, by the audience), CS (middle), SL / SR from the performer's view
// facing the audience — so stage left is on the right of the plan.
function StageLabels({ st, fs, round }) {
  const f = fs * 0.75, x0 = st.x, x1 = st.x + st.w, y0 = st.y, y1 = st.y + (round ? st.w : st.h), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const T = ({ x, y, t, a = 'middle' }) => <text x={x} y={y} fontSize={f} textAnchor={a} fill="#7A8699" fontWeight="700" pointerEvents="none">{t}</text>;
  return (
    <g className="stage-labels">
      <T x={cx} y={y0 + f * 1.4} t="US" />
      <T x={cx} y={y1 + f * 1.3} t="DS" />
      <T x={cx} y={cy - f * 1.3} t="CS" />
      <T x={x0 + 1.1} y={cy} t="SR" a="start" />
      <T x={x1 - 0.5} y={cy} t="SL" a="end" />
    </g>
  );
}

// Stage size lines: width, depth (and runway) in metres / feet, plus the height.
function StageDims({ v, st, fs, stageH }) {
  const f = fs * 0.8, s = v.stage;
  if (s.shape === 'round') {
    return <g><Dim x1={st.x} y1={st.y + st.w / 2} x2={st.x + st.w} y2={st.y + st.w / 2} text={`⌀ ${mFt(st.w)}`} fs={f} /><text x={st.x + st.w / 2} y={st.y + st.w / 2 + fs * 1.8} fontSize={f} textAnchor="middle" fill="#475467" pointerEvents="none">H {mFt(stageH)}</text></g>;
  }
  return (
    <g>
      <Dim x1={st.x} y1={st.front - 0.55} x2={st.x + st.w} y2={st.front - 0.55} text={`W ${mFt(st.w)}`} fs={f} />
      <Dim x1={st.x + 0.55} y1={st.y} x2={st.x + 0.55} y2={st.front} text={`D ${mFt(st.h)}`} fs={f} />
      <text x={st.x + st.w / 2} y={st.y + st.h / 2 + fs * 1.6} fontSize={f} textAnchor="middle" fill="#475467" fontWeight="700" pointerEvents="none">H {mFt(stageH)}</text>
      {s.shape === 'T' && s.runW > 0 && s.runD > 0 && <Dim x1={runwayX(v) + s.runW + 0.5} y1={st.front} x2={runwayX(v) + s.runW + 0.5} y2={st.front + s.runD} text={`Runway ${mFt(s.runD)} × ${mFt(s.runW)}`} fs={f} />}
    </g>
  );
}

// While setting the scale or tracing the room: the points so far and a line to the pointer.
function TraceDraft({ d, cur, fs, lw }) {
  const pts = d.pts || [];
  const col = d.mode === 'scale' ? '#D92D20' : '#1F5FD6';
  const all = cur ? [...pts, [cur.x, cur.y]] : pts;
  return (
    <g pointerEvents="none">
      {all.length > 1 && <polyline points={all.map((p) => p.join(',')).join(' ')} fill="none" stroke={col} strokeWidth={lw * 2.2} strokeDasharray={`${lw * 6} ${lw * 3}`} />}
      {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={lw * (i === 0 && d.mode === 'trace' ? 7 : 4)} fill={i === 0 && d.mode === 'trace' ? '#FFFFFF' : col} stroke={col} strokeWidth={lw * 1.5} />)}
      {d.hint && cur && <text x={cur.x} y={cur.y} dx={fs * 0.6} dy={-fs * 0.6} fontSize={fs} fill={col} fontWeight="700" stroke="#FFFFFF" strokeWidth={fs * 0.25} paintOrder="stroke">{d.hint}</text>}
    </g>
  );
}

// While the 3D view is on screen the 2D plan is hidden: skip redrawing it until it is shown again.
export default memo(PlotCanvas, (a, b) => a.frozen && b.frozen);

// Pixel tab on the plan: each LED tape strip as a line of coloured dots, playing its effect.
const PixelLayer = memo(function PixelLayer({ strips, ctx, animate, dim, fade = 1, selId, lineW, onDown, onPointDown }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!animate) return undefined;
    let raf = 0, last = 0; const t0 = performance.now();
    const tick = (now) => { if (now - last > 66) { last = now; setT((now - t0) / 1000); } raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animate]);
  const time = ctx.songT ?? t;
  const toCss = (c) => `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;
  return (
    <g opacity={(dim ? 0.55 : 1) * fade} style={fade > 0 ? undefined : { display: 'none' }}>
      {strips.map((st) => {
        const sm = stripSamples(st, 160);
        const sel = st.id === selId;
        const path = (st.closed && st.points.length > 2 ? [...st.points, st.points[0]] : st.points).map((q) => `${q.x},${q.y}`).join(' ');
        return (
          <g key={st.id} onPointerDown={onDown ? (e) => onDown(e, st.id) : undefined} style={{ cursor: onDown ? 'grab' : 'default' }}>
            <polyline points={path} fill="none" stroke={sel ? '#E5348A' : '#1B2430'} strokeWidth={lineW * (sel ? 9 : 6)} strokeLinejoin="round" opacity={sel ? 0.9 : 0.75} />
            {sm.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={lineW * 2.6} fill={toCss(pixelColor(st, p.u, time, ctx))} />)}
            <polyline points={path} fill="none" stroke="transparent" strokeWidth={lineW * 16} />
            {sel && onPointDown && st.points.map((q, i) => <circle key={'h' + i} cx={q.x} cy={q.y} r={lineW * 7} fill="#fff" stroke="#E5348A" strokeWidth={lineW * 2.5} style={{ cursor: 'move' }} onPointerDown={(e) => onPointDown(e, `${st.id}:${i}`)}><title>Corner {i + 1}: drag to move</title></circle>)}
          </g>
        );
      })}
    </g>
  );
});
