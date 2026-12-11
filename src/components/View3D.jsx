// 3D view of the whole venue (built from the 2D layout).
// Smooth by design: it only redraws when something changes, drags move just that item,
// beams are reused, and Quality (Smooth / Best) sets the resolution.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildRoom, buildSeating, buildLx, buildSound, buildLed, buildBeams, hideBeams, settings3d, floorAt } from '../three/build.js';
import { hangHeight } from '../model/showlight.js';
import { stageRect, roomPolygon, pointInPolygon } from '../model/project.js';
import { wallSpec } from '../model/led.js';

const isTouch = () => typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
const getPref = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const setPref = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

export default function View3D(props) {
  const { active, project, fixtures, seating, soundLib, ledLib, sel, multi = [], showLight, clock, cmd } = props;
  const wrap = useRef(null);
  const ctx = useRef(null);
  const [walk, setWalk] = useState(false);
  const [hint, setHint] = useState('');
  const [quality, setQuality] = useState(() => getPref('oneplot:3dquality', isTouch() ? 'smooth' : 'best'));
  const [fpsOn, setFpsOn] = useState(() => getPref('oneplot:fps', '0') === '1');
  const [fps, setFps] = useState(0);
  const s = settings3d(project);
  const latest = useRef(props);
  latest.current = props;
  const fpsRef = useRef(fpsOn);
  fpsRef.current = fpsOn;
  const dirty = () => { if (ctx.current) ctx.current.dirty = true; };

  // ---------- set up once ----------
  useEffect(() => {
    const el = wrap.current;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#E9EDF2');
    const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 600);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.15;
    controls.screenSpacePanning = true;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    const hemi = new THREE.HemisphereLight('#FFFFFF', '#8A8070', 1.7);
    const sun = new THREE.DirectionalLight('#FFFFFF', 1.1); sun.position.set(-20, 40, 30);
    scene.add(hemi, sun);
    const groups = {};
    ['room', 'seating', 'lx', 'sound', 'led', 'beams', 'labels', 'sel'].forEach((k) => { groups[k] = new THREE.Group(); scene.add(groups[k]); });
    const c = { renderer, scene, camera, controls, groups, hemi, sun, keys: {}, raf: 0, fly: null, drag: null, look: null, dirty: true, frames: 0, fpsT: performance.now() };
    controls.addEventListener('change', () => { c.dirty = true; });
    // screen position of a 3D point (used by the automatic tests)
    c.toScreen = (x, y, z) => { const v = new THREE.Vector3(x, y, z).project(camera); const r = renderer.domElement.getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; };
    window.__oneplot3d = c;
    ctx.current = c;
    const resize = () => { const w = el.clientWidth || 800, h = el.clientHeight || 600; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); c.dirty = true; };
    c.resize = resize;
    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    preset('foh', true);
    return () => { ro.disconnect(); cancelAnimationFrame(c.raf); controls.dispose(); renderer.dispose(); el.removeChild(renderer.domElement); ctx.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // quality: Smooth = fewer pixels and simpler beams (phones, older iPads), Best = full detail
  useEffect(() => {
    const c = ctx.current; if (!c) return;
    c.renderer.setPixelRatio(quality === 'best' ? Math.min(window.devicePixelRatio || 1, 2) : 1);
    c.quality = quality; c.resize(); setPref('oneplot:3dquality', quality);
    const P = latest.current;
    if (P.showLight) buildBeams(c.groups.beams, P.project, P.fixtures, settings3d(P.project), clock ? clock.t : null, quality);
    c.dirty = true;
  }, [quality]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setPref('oneplot:fps', fpsOn ? '1' : '0'), [fpsOn]);

  // ---------- rebuild parts only when their own data changes ----------
  const roomKey = JSON.stringify([project.venue, project.items, project.view3d]);
  const lxKey = JSON.stringify([fixtures.map((f) => [f.key, f.placed, f.libId, f.type, f.name]), project.lx.trusses]);
  useEffect(() => { const c = ctx.current; if (c) { buildRoom(c.groups.room, project, s); dirty(); } }, [roomKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = ctx.current; if (c) { buildSeating(c.groups.seating, project, seating, s); dirty(); } }, [seating, roomKey, project.info.pax]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = ctx.current; if (c) { buildLx(c.groups.lx, project, fixtures, s); dirty(); } }, [lxKey, roomKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = ctx.current; if (c) { buildSound(c.groups.sound, project, soundLib, s); dirty(); } }, [project.sound, soundLib, roomKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = ctx.current; if (c) { buildLed(c.groups.led, project, ledLib, s); dirty(); } }, [project.led, ledLib, roomKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // names above lights, speakers, trusses and LED walls
  useEffect(() => {
    const c = ctx.current; if (!c) return;
    const g = c.groups.labels;
    g.traverse((o) => { if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
    g.clear();
    if (!s.labels) { dirty(); return; }
    const add = (text, x, y, z, color = '#1B2430') => {
      const cv = document.createElement('canvas'); const fs = 40;
      const m0 = cv.getContext('2d'); m0.font = `600 ${fs}px Inter, Arial, sans-serif`;
      cv.width = Math.ceil(m0.measureText(text).width) + 24; cv.height = fs + 16;
      const x2 = cv.getContext('2d');
      x2.fillStyle = 'rgba(255,255,255,0.88)'; x2.fillRect(0, 0, cv.width, cv.height);
      x2.font = `600 ${fs}px Inter, Arial, sans-serif`; x2.fillStyle = color; x2.textBaseline = 'middle'; x2.fillText(text, 12, cv.height / 2 + 2);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
      const hgt = 0.22; sp.scale.set((hgt * cv.width) / cv.height, hgt, 1);
      sp.position.set(x, y, z); sp.renderOrder = 10;
      g.add(sp);
    };
    fixtures.forEach((f) => { if (f.placed && f.placed.pos !== 'Parking') { const h = hangHeight(f, project.lx.trusses); add(f.name, f.placed.x, h < 1 ? floorAt(project, s, f.placed.x, f.placed.y) + 1.0 : h - 1.0, f.placed.y, '#1F5FD6'); } });
    project.lx.trusses.forEach((t) => add(t.name, t.x + (t.dir === 'h' ? t.len / 2 : 0), (Number(t.trim) || 6) + 0.4, t.y + (t.dir === 'h' ? 0 : t.len / 2)));
    project.sound.items.filter((it) => it.kind === 'speaker' || it.kind === 'console').forEach((it) => add(it.name || (it.kind === 'console' ? 'FOH' : 'Speaker'), it.x, it.mount === 'flown' ? (Number(it.height) || 8) + 0.5 : 2.6, it.y, '#0E9384'));
    project.led.walls.forEach((w) => { const sp = wallSpec(w, ledLib); add(`${w.name} · ${sp.widthM}×${sp.heightM} m`, w.x, (w.mount === 'flown' ? 2 : floorAt(project, s, w.x, w.y)) + (sp.heightM || 1) + 0.4, w.y, '#7A5AF8'); });
    dirty();
  }, [lxKey, project.sound, project.led, roomKey, s.labels]); // eslint-disable-line react-hooks/exhaustive-deps

  // SHOW LIGHT: beams follow the animation clock directly (no React re-render per frame)
  useEffect(() => {
    const c = ctx.current; if (!c) return undefined;
    c.hemi.intensity = showLight ? 0.18 : 1.7; c.sun.intensity = showLight ? 0.05 : 1.1;
    c.scene.background = new THREE.Color(showLight ? '#05070D' : '#E9EDF2');
    const draw = (t) => {
      const P = latest.current;
      if (P.showLight) buildBeams(c.groups.beams, P.project, P.fixtures, settings3d(P.project), t, c.quality); else hideBeams(c.groups.beams);
      c.dirty = true;
    };
    draw(clock ? clock.t : null);
    return clock && showLight ? clock.sub(draw) : undefined;
  }, [showLight, lxKey, project.lx.show, roomKey, clock]); // eslint-disable-line react-hooks/exhaustive-deps

  // selection boxes (they follow an item while you drag it)
  useEffect(() => {
    const c = ctx.current; if (!c) return;
    c.groups.sel.clear();
    const ids = new Set([...(sel ? [sel.kind + ':' + sel.id] : []), ...multi.map((m) => m.kind + ':' + m.id)]);
    ['lx', 'sound', 'led', 'room'].forEach((k) => c.groups[k].children.forEach((o) => {
      const p = o.userData.pick;
      if (p && ids.has(p.kind + ':' + p.id)) c.groups.sel.add(new THREE.BoxHelper(o, '#1F5FD6'));
    }));
    dirty();
  }, [sel, multi, lxKey, project.sound, project.led, roomKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- render loop: runs while 3D is on screen, but only draws when something changed ----------
  useEffect(() => {
    const c = ctx.current; if (!c || !active) return undefined;
    c.dirty = true;
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (c.fly) {
        const k = Math.min(1, (now - c.fly.t0) / 500), e = 1 - (1 - k) ** 3;
        c.camera.position.lerpVectors(c.fly.p0, c.fly.p1, e); c.controls.target.lerpVectors(c.fly.t0v, c.fly.t1, e);
        if (k >= 1) c.fly = null;
        c.dirty = true;
      }
      if (c.walk) walkStep(c, dt); else c.controls.update();
      if (c.dirty) { c.renderer.render(c.scene, c.camera); c.dirty = false; c.frames += 1; }
      if (now - c.fpsT > 1000) { if (fpsRef.current) setFps(Math.round((c.frames * 1000) / (now - c.fpsT))); c.frames = 0; c.fpsT = now; }
      c.raf = requestAnimationFrame(tick);
    };
    c.raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(c.raf);
  }, [active]);

  function walkStep(c, dt) {
    const sp = (c.keys.shift ? 6 : 2.5) * dt;
    const fwd = new THREE.Vector3(); c.camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
    const mv = new THREE.Vector3();
    if (c.keys.w || c.keys.arrowup || c.keys.padF) mv.add(fwd);
    if (c.keys.s || c.keys.arrowdown || c.keys.padB) mv.sub(fwd);
    if (c.keys.d || c.keys.arrowright || c.keys.padR) mv.add(right);
    if (c.keys.a || c.keys.arrowleft || c.keys.padL) mv.sub(right);
    if (!mv.lengthSq()) return;
    mv.normalize().multiplyScalar(sp);
    const pr = latest.current.project;
    const next = c.camera.position.clone().add(mv);
    // stay inside the room (30 cm from the walls)
    const poly = roomPolygon(pr.venue);
    const inside = (x, z) => [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].every(([dx, dz]) => pointInPolygon(x + dx, z + dz, poly));
    if (!inside(next.x, next.z)) {
      if (inside(next.x, c.camera.position.z)) next.z = c.camera.position.z;
      else if (inside(c.camera.position.x, next.z)) next.x = c.camera.position.x;
      else return;
    }
    next.y = floorAt(pr, settings3d(pr), next.x, next.z) + 1.6;
    c.camera.position.copy(next);
    c.dirty = true;
  }

  // ---------- camera presets / commands ----------
  function preset(name, instant) {
    const c = ctx.current; if (!c) return;
    const p = latest.current.project, v = p.venue, st = stageRect(v), s3 = settings3d(p);
    const cx = v.width / 2;
    const views = {
      foh: { pos: [cx, 4.5, v.length + 4], target: [cx, 1.5, st ? st.h : 3] },
      stage: { pos: [cx, s3.stageH + 1.7, st ? st.h - 0.5 : 2], target: [cx, 1.2, v.length * 0.7] },
      top: { pos: [cx, Math.max(v.width, v.length) * 1.25, v.length / 2 + 0.01], target: [cx, 0, v.length / 2] },
      guest: { pos: [cx + v.width * 0.18, 1.2, v.length * 0.65], target: [cx, 2, st ? st.h / 2 : 2] },
      corner: { pos: [-4, v.length * 0.9, v.length + 6], target: [cx, 0, v.length / 2] },
    };
    const vw = views[name] || views.foh;
    if (c.walk) setWalkMode(false);
    if (instant || !latest.current.active) { c.camera.position.set(...vw.pos); c.controls.target.set(...vw.target); c.controls.update(); c.dirty = true; return; }
    c.fly = { t0: performance.now(), p0: c.camera.position.clone(), p1: new THREE.Vector3(...vw.pos), t0v: c.controls.target.clone(), t1: new THREE.Vector3(...vw.target) };
  }
  function setWalkMode(on) {
    const c = ctx.current; if (!c) return;
    c.walk = on; c.controls.enabled = !on; setWalk(on);
    if (on) {
      const p = latest.current.project;
      const pos = c.camera.position.clone();
      if (!pointInPolygon(pos.x, pos.z, roomPolygon(p.venue))) pos.set(p.venue.width / 2, 0, p.venue.length - 1.5);
      pos.y = floorAt(p, settings3d(p), pos.x, pos.z) + 1.6;
      c.camera.position.copy(pos);
      c.camera.lookAt(p.venue.width / 2, 1.6, 0);
      setHint('Walk: W A S D or arrows to move (Shift = faster), drag to look around. Esc to stop.');
    } else {
      setHint('');
      const dirV = new THREE.Vector3(); c.camera.getWorldDirection(dirV);
      c.controls.target.copy(c.camera.position).addScaledVector(dirV, 6);
    }
    c.dirty = true;
  }
  useEffect(() => {
    if (!cmd) return;
    if (cmd.type === 'preset') preset(cmd.name);
    if (cmd.type === 'walk') setWalkMode(!ctx.current?.walk);
    if (cmd.type === 'fit') preset('corner');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cmd]);

  // keys for walk mode
  useEffect(() => {
    if (!active) return undefined;
    const typing = (e) => /input|textarea|select/i.test(e.target.tagName);
    const k = (e) => e.key.toLowerCase();
    const dn = (e) => { const c = ctx.current; if (!c || typing(e)) return; c.keys[k(e)] = true; if (e.key === 'Escape' && c.walk) setWalkMode(false); if (c.walk && e.key.startsWith('Arrow')) e.preventDefault(); };
    const up = (e) => { const c = ctx.current; if (c) c.keys[k(e)] = false; };
    const blur = () => { const c = ctx.current; if (c) c.keys = {}; };
    window.addEventListener('keydown', dn); window.addEventListener('keyup', up); window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', dn); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- picking, dragging, fly-to ----------
  const ray = useRef(new THREE.Raycaster());
  function pick(e) {
    const c = ctx.current; const r = c.renderer.domElement.getBoundingClientRect();
    const m = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.current.setFromCamera(m, c.camera);
    const hits = ray.current.intersectObjects([c.groups.beams, c.groups.lx, c.groups.sound, c.groups.led, c.groups.room], true);
    const hit = hits.find((h) => h.object.userData.pick && h.object.visible);
    return { hit, ray: ray.current.ray.clone(), any: hits[0] };
  }
  const planeHit = (rayObj, y) => { const pt = new THREE.Vector3(); return rayObj.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), pt) ? pt : null; };
  function rootOf(obj) { let o = obj; while (o.parent && o.parent.userData.pick && o.parent.userData.pick.id === obj.userData.pick.id) o = o.parent; return o; }
  function posOf(t) {
    const p = latest.current.project;
    if (t.kind === 'fixture') { const f = latest.current.fixtures.find((z) => z.key === t.id); return f && f.placed ? { x: f.placed.x, y: f.placed.y } : null; }
    if (t.kind === 'sitem') { const it = p.sound.items.find((z) => z.id === t.id); return it ? { x: it.x, y: it.y } : null; }
    if (t.kind === 'wall') { const w = p.led.walls.find((z) => z.id === t.id); return w ? { x: w.x, y: w.y } : null; }
    if (t.kind === 'screen') { const w = p.led.screens.find((z) => z.id === t.id); return w ? { x: w.x, y: w.y } : null; }
    if (t.kind === 'truss') { const w = p.lx.trusses.find((z) => z.id === t.id); return w ? { x: w.x, y: w.y } : null; }
    if (t.kind === 'item') { const it = p.items.find((z) => z.id === t.id); return it ? { x: it.x, y: it.y } : null; }
    if (t.kind === 'aim') return { x: 0, y: 0 };
    return null;
  }
  function onDown(e) {
    const c = ctx.current; if (!c) return;
    if (c.walk) { c.look = { x: e.clientX, y: e.clientY }; return; }
    if (e.button !== 0) return;
    const { hit, ray: r } = pick(e);
    if (!hit) { c.down = { x: e.clientX, y: e.clientY, empty: true }; return; }
    const t = hit.object.userData.pick;
    const P = latest.current;
    // Shift+click: add to / take out of the selection
    if (e.shiftKey && t.kind !== 'aim' && P.onMulti) {
      const key = (m) => m.kind + ':' + m.id;
      const cur = P.multi && P.multi.length ? [...P.multi] : P.sel ? [P.sel] : [];
      const next = cur.some((m) => key(m) === key(t)) ? cur.filter((m) => key(m) !== key(t)) : [...cur, t];
      if (next.length === 1) { P.onMulti([]); P.onSelect(next[0]); } else { P.onSelect(null); P.onMulti(next); }
      c.down = null;
      return;
    }
    const o = posOf(t);
    c.down = { x: e.clientX, y: e.clientY, t };
    if (!o) return;
    const inMulti = (P.multi || []).some((m) => m.kind === t.kind && m.id === t.id);
    if (t.kind !== 'aim' && !inMulti) P.onSelect(t);
    const p0 = planeHit(r, hit.point.y);
    if (!p0) return;
    const root = rootOf(hit.object);
    c.drag = { t, planeY: hit.point.y, root, start: root.position.clone(), o, off: t.kind === 'aim' ? { x: 0, y: 0 } : { x: o.x - p0.x, y: o.y - p0.z }, moved: false, last: null };
    c.controls.enabled = false;
  }
  function onMoveEv(e) {
    const c = ctx.current; if (!c) return;
    if (c.walk && c.look) {
      const dx = e.clientX - c.look.x, dy = e.clientY - c.look.y; c.look = { x: e.clientX, y: e.clientY };
      const eul = new THREE.Euler().setFromQuaternion(c.camera.quaternion, 'YXZ');
      eul.y -= dx * 0.004; eul.x = Math.max(-1.3, Math.min(1.3, eul.x - dy * 0.004));
      c.camera.quaternion.setFromEuler(eul); c.dirty = true;
      return;
    }
    if (!c.drag) return;
    if (!c.drag.moved && c.down && Math.hypot(e.clientX - c.down.x, e.clientY - c.down.y) < 4) return;
    const { ray: r } = pick(e);
    const p = planeHit(r, c.drag.planeY);
    if (!p) return;
    const snap = (n) => Math.round(n * 10) / 10;
    const x = snap(p.x + c.drag.off.x), y = snap(p.z + c.drag.off.y);
    c.drag.moved = true; c.drag.last = { x, y };
    if (c.drag.t.kind === 'aim') { latest.current.onMove(c.drag.t, x, y); return; }
    // move just this item on screen; the layout is updated once, when you let go
    c.drag.root.position.x = c.drag.start.x + (x - c.drag.o.x);
    c.drag.root.position.z = c.drag.start.z + (y - c.drag.o.y);
    c.groups.sel.children.forEach((h) => h.update && h.update());
    c.dirty = true;
  }
  function onUp(e) {
    const c = ctx.current; if (!c) return;
    c.look = null;
    if (c.drag) {
      const d = c.drag; c.drag = null; c.controls.enabled = !c.walk;
      if (d.moved && d.last) {
        if (d.t.kind !== 'aim') latest.current.onMove(d.t, d.last.x, d.last.y);
        latest.current.onCommit(d.t);
      }
    } else if (c.down && c.down.empty && Math.hypot(e.clientX - c.down.x, e.clientY - c.down.y) < 4) {
      latest.current.onSelect(null);
      if (latest.current.onMulti) latest.current.onMulti([]);
    }
    c.down = null;
  }
  function onDbl(e) {
    const c = ctx.current; if (!c || c.walk) return;
    const { hit, any } = pick(e);
    const target = hit ? new THREE.Box3().setFromObject(rootOf(hit.object)).getCenter(new THREE.Vector3()) : any ? any.point : null;
    if (!target) return;
    const dirV = new THREE.Vector3().subVectors(c.camera.position, c.controls.target).normalize();
    c.fly = { t0: performance.now(), p0: c.camera.position.clone(), p1: target.clone().addScaledVector(dirV, hit ? 3.5 : 8), t0v: c.controls.target.clone(), t1: target.clone() };
  }
  const pad = (k, on) => { const c = ctx.current; if (c) c.keys[k] = on; };

  return (
    <div className="view3d" style={{ display: active ? 'block' : 'none' }}>
      <div ref={wrap} className="view3d-canvas" onPointerDown={onDown} onPointerMove={onMoveEv} onPointerUp={onUp} onPointerLeave={onUp} onDoubleClick={onDbl} onContextMenu={(e) => e.preventDefault()} />
      <div className="v3-cams">
        {[['foh', 'FOH'], ['stage', 'Stage'], ['guest', 'Guest'], ['top', 'Top'], ['corner', 'Corner']].map(([id, label]) => <button key={id} className="btn small" onClick={() => preset(id)}>{label}</button>)}
        <button className={'btn small' + (walk ? ' primary' : '')} onClick={() => setWalkMode(!walk)}>{walk ? 'Stop walking' : '🚶 Walk'}</button>
      </div>
      <div className="v3-quality">
        <div className="seg" role="group" aria-label="3D quality">
          <button className={quality === 'smooth' ? 'on' : ''} onClick={() => setQuality('smooth')} title="Faster: lower resolution, simpler beams">Smooth</button>
          <button className={quality === 'best' ? 'on' : ''} onClick={() => setQuality('best')} title="Sharpest picture">Best</button>
        </div>
        <label className="check small"><input type="checkbox" checked={fpsOn} onChange={(e) => setFpsOn(e.target.checked)} /> FPS</label>
        {fpsOn && <span className="v3-fps" aria-label="Frames per second">{fps ? `${fps} fps` : 'idle'}</span>}
      </div>
      {walk && (
        <div className="v3-pad" aria-label="Walk controls">
          {[['padF', '▲', 'Forward'], ['padL', '◀', 'Left'], ['padB', '▼', 'Back'], ['padR', '▶', 'Right']].map(([k, ch, label]) => (
            <button key={k} className={'v3-' + k} aria-label={label} onPointerDown={(e) => { e.stopPropagation(); pad(k, true); }} onPointerUp={() => pad(k, false)} onPointerLeave={() => pad(k, false)}>{ch}</button>
          ))}
        </div>
      )}
      <div className="v3-help">{hint || 'Drag = orbit · Right-drag / 2 fingers = pan · Scroll / pinch = zoom · Double-click = fly to item · Drag an item to move it · Shift+click = add to selection'}</div>
    </div>
  );
}
