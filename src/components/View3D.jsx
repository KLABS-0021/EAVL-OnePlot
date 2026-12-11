// 3D view of the whole venue (built from the 2D layout).
// Orbit / Pan / Zoom like SketchUp, Walk mode, camera presets, double-click to fly to an item,
// click to select (same selection as 2D), drag to move lights, speakers, LED walls, screens and aim points.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildRoom, buildSeating, buildLx, buildSound, buildLed, buildBeams, settings3d, floorAt } from '../three/build.js';
import { hangHeight } from '../model/showlight.js';
import { stageRect } from '../model/project.js';

export default function View3D(props) {
  const { active, project, fixtures, seating, soundLib, ledLib, sel, multi = [], onSelect, onMove, onCommit, showLight, showTime, cmd } = props;
  const wrap = useRef(null);
  const ctx = useRef(null);
  const [walk, setWalk] = useState(false);
  const [hint, setHint] = useState('');
  const s = settings3d(project);
  const latest = useRef(props);
  latest.current = props;

  // ---------- set up once ----------
  useEffect(() => {
    const el = wrap.current;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 600);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.12;
    controls.screenSpacePanning = true;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    const hemi = new THREE.HemisphereLight('#FFFFFF', '#8A8070', 1.6);
    const sun = new THREE.DirectionalLight('#FFFFFF', 1.2); sun.position.set(-20, 40, 30);
    scene.add(hemi, sun);
    const groups = {};
    ['room', 'seating', 'lx', 'sound', 'led', 'beams', 'sel'].forEach((k) => { groups[k] = new THREE.Group(); scene.add(groups[k]); });
    const c = { renderer, scene, camera, controls, groups, hemi, sun, keys: {}, raf: 0, fly: null, drag: null, look: null, walkVel: new THREE.Vector3() };
    ctx.current = c;
    // screen position of a 3D point (used by the automatic tests)
    c.toScreen = (x, y, z) => { const v = new THREE.Vector3(x, y, z).project(camera); const r = renderer.domElement.getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; };
    window.__oneplot3d = c;
    const resize = () => { const w = el.clientWidth || 800, h = el.clientHeight || 600; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    preset('foh');
    return () => { ro.disconnect(); cancelAnimationFrame(c.raf); controls.dispose(); renderer.dispose(); el.removeChild(renderer.domElement); ctx.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- rebuild parts when the layout changes ----------
  const room = JSON.stringify([project.venue, project.items, project.view3d]);
  useEffect(() => { const c = ctx.current; if (c) buildRoom(c.groups.room, project, s); }, [room]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = ctx.current; if (c) buildSeating(c.groups.seating, project, seating, s); }, [seating, room, project.info.pax]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = ctx.current; if (c) buildLx(c.groups.lx, project, fixtures, s); }, [fixtures, project.lx.trusses, room]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = ctx.current; if (c) buildSound(c.groups.sound, project, soundLib, s); }, [project.sound, soundLib, room]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = ctx.current; if (c) buildLed(c.groups.led, project, ledLib, s); }, [project.led, ledLib, room]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const c = ctx.current; if (!c) return;
    if (showLight) buildBeams(c.groups.beams, project, fixtures, s, showTime); else c.groups.beams.clear();
    // darker room when the show is on
    c.hemi.intensity = showLight ? 0.18 : 1.6; c.sun.intensity = showLight ? 0.05 : 1.2;
    c.scene.background = new THREE.Color(showLight ? '#05070D' : '#E9EDF2');
  }, [showLight, showTime, fixtures, project.lx, room]); // eslint-disable-line react-hooks/exhaustive-deps

  // selection outline
  useEffect(() => {
    const c = ctx.current; if (!c) return;
    c.groups.sel.clear();
    const ids = new Set([...(sel ? [sel.kind + ':' + sel.id] : []), ...multi.map((m) => m.kind + ':' + m.id)]);
    if (!ids.size) return;
    ['lx', 'sound', 'led', 'room'].forEach((k) => c.groups[k].children.forEach((o) => {
      const p = o.userData.pick;
      if (p && ids.has(p.kind + ':' + p.id)) { const h = new THREE.BoxHelper(o, '#1F5FD6'); c.groups.sel.add(h); }
    }));
  }, [sel, multi, fixtures, project.sound, project.led, project.lx.trusses]);

  // ---------- render loop (only while 3D is on screen) ----------
  useEffect(() => {
    const c = ctx.current; if (!c || !active) return undefined;
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (c.fly) {
        const k = Math.min(1, (now - c.fly.t0) / 600), e = 1 - (1 - k) ** 3;
        c.camera.position.lerpVectors(c.fly.p0, c.fly.p1, e); c.controls.target.lerpVectors(c.fly.t0v, c.fly.t1, e);
        if (k >= 1) c.fly = null;
      }
      if (c.walk) {
        const sp = (c.keys.Shift ? 6 : 2.5) * dt;
        const fwd = new THREE.Vector3(); c.camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
        const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
        const mv = new THREE.Vector3();
        if (c.keys.w || c.keys.ArrowUp || c.keys.padF) mv.add(fwd);
        if (c.keys.s || c.keys.ArrowDown || c.keys.padB) mv.sub(fwd);
        if (c.keys.d || c.keys.ArrowRight || c.keys.padR) mv.add(right);
        if (c.keys.a || c.keys.ArrowLeft || c.keys.padL) mv.sub(right);
        if (mv.lengthSq()) {
          mv.normalize().multiplyScalar(sp);
          c.camera.position.add(mv);
          const pr = latest.current.project;
          c.camera.position.y = floorAt(pr, settings3d(pr), c.camera.position.x, c.camera.position.z) + 1.6;
        }
      } else c.controls.update();
      c.renderer.render(c.scene, c.camera);
      c.raf = requestAnimationFrame(tick);
    };
    c.raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(c.raf);
  }, [active]);

  // ---------- camera presets / commands from the panel ----------
  function preset(name) {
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
    setWalkMode(false);
    c.fly = { t0: performance.now(), p0: c.camera.position.clone(), p1: new THREE.Vector3(...vw.pos), t0v: c.controls.target.clone(), t1: new THREE.Vector3(...vw.target) };
    if (!c.raf || !latest.current.active) { c.camera.position.set(...vw.pos); c.controls.target.set(...vw.target); c.fly = null; c.controls.update(); }
  }
  function setWalkMode(on) {
    const c = ctx.current; if (!c) return;
    c.walk = on; c.controls.enabled = !on; setWalk(on);
    if (on) {
      const p = latest.current.project;
      const pos = c.camera.position.clone(); pos.y = floorAt(p, settings3d(p), pos.x, pos.z) + 1.6;
      if (pos.x < 0 || pos.z < 0 || pos.x > p.venue.width || pos.z > p.venue.length) pos.set(p.venue.width / 2, 1.6, p.venue.length - 1.5);
      c.camera.position.copy(pos);
      c.camera.lookAt(p.venue.width / 2, 1.6, 0);
      setHint('Walk: W A S D or arrows to move (Shift = faster), drag to look around. Esc to stop.');
    } else setHint('');
  }
  useEffect(() => {
    if (!cmd) return;
    if (cmd.type === 'preset') preset(cmd.name);
    if (cmd.type === 'walk') setWalkMode(!ctx.current?.walk);
    if (cmd.type === 'fit') preset('corner');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cmd]);

  // keyboard for walk mode
  useEffect(() => {
    if (!active) return undefined;
    const typing = (e) => /input|textarea|select/i.test(e.target.tagName);
    const dn = (e) => { const c = ctx.current; if (!c || typing(e)) return; c.keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = true; if (e.key === 'Escape' && c.walk) setWalkMode(false); if (c.walk && e.key.startsWith('Arrow')) e.preventDefault(); };
    const up = (e) => { const c = ctx.current; if (!c) return; c.keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = false; };
    window.addEventListener('keydown', dn); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', dn); window.removeEventListener('keyup', up); };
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
  function planeHit(rayObj, y) {
    const pt = new THREE.Vector3();
    return rayObj.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), pt) ? pt : null;
  }
  function posOf(t) {
    const p = latest.current.project;
    if (t.kind === 'fixture') { const f = latest.current.fixtures.find((z) => z.key === t.id); return f && f.placed ? { x: f.placed.x, y: f.placed.y, h: hangHeight(f, p.lx.trusses) } : null; }
    if (t.kind === 'sitem') { const it = p.sound.items.find((z) => z.id === t.id); return it ? { x: it.x, y: it.y, h: 0 } : null; }
    if (t.kind === 'wall') { const w = p.led.walls.find((z) => z.id === t.id); return w ? { x: w.x, y: w.y, h: 0 } : null; }
    if (t.kind === 'screen') { const w = p.led.screens.find((z) => z.id === t.id); return w ? { x: w.x, y: w.y, h: 0 } : null; }
    if (t.kind === 'truss') { const w = p.lx.trusses.find((z) => z.id === t.id); return w ? { x: w.x, y: w.y, h: Number(w.trim) || 6 } : null; }
    if (t.kind === 'aim') return { x: 0, y: 0, h: 0, aim: true };
    if (t.kind === 'item') { const it = p.items.find((z) => z.id === t.id); return it ? { x: it.x, y: it.y, h: 0 } : null; }
    return null;
  }
  function onDown(e) {
    const c = ctx.current; if (!c) return;
    if (c.walk) { c.look = { x: e.clientX, y: e.clientY }; return; }
    if (e.button !== 0) return;
    const { hit, ray: r } = pick(e);
    if (!hit) { c.down = { x: e.clientX, y: e.clientY, empty: true }; return; }
    const t = hit.object.userData.pick;
    const o = posOf(t);
    c.down = { x: e.clientX, y: e.clientY, t };
    if (!o) return;
    // select it right away (lights keep a selection of many lights if they are part of it)
    const inMulti = (latest.current.multi || []).some((m) => m.kind === t.kind && m.id === t.id);
    if (t.kind !== 'aim' && !inMulti) latest.current.onSelect(t);
    // drag on a flat plane at the height where you grabbed it, so it stays under the pointer
    const planeY = hit.point.y;
    const p0 = planeHit(r, planeY);
    if (!p0) return;
    c.drag = { t, planeY, off: t.kind === 'aim' ? { x: 0, y: 0 } : { x: o.x - p0.x, y: o.y - p0.z }, moved: false };
    c.controls.enabled = false;
  }
  function onMoveEv(e) {
    const c = ctx.current; if (!c) return;
    if (c.walk && c.look) {
      const dx = e.clientX - c.look.x, dy = e.clientY - c.look.y; c.look = { x: e.clientX, y: e.clientY };
      const eul = new THREE.Euler().setFromQuaternion(c.camera.quaternion, 'YXZ');
      eul.y -= dx * 0.004; eul.x = Math.max(-1.3, Math.min(1.3, eul.x - dy * 0.004));
      c.camera.quaternion.setFromEuler(eul);
      return;
    }
    if (!c.drag) return;
    if (!c.drag.moved && c.down && Math.hypot(e.clientX - c.down.x, e.clientY - c.down.y) < 4) return;
    const { ray: r } = pick(e);
    const p = planeHit(r, c.drag.planeY);
    if (!p) return;
    const snap = (n) => Math.round(n * 10) / 10;
    c.drag.moved = true;
    latest.current.onMove(c.drag.t, snap(p.x + c.drag.off.x), snap(p.z + c.drag.off.y));
  }
  function onUp(e) {
    const c = ctx.current; if (!c) return;
    c.look = null;
    if (c.drag) {
      if (c.drag.moved) latest.current.onCommit(c.drag.t);
      c.drag = null; c.controls.enabled = !c.walk;
    } else if (c.down && c.down.empty && Math.hypot(e.clientX - c.down.x, e.clientY - c.down.y) < 4) latest.current.onSelect(null);
    c.down = null;
  }
  function onDbl(e) {
    const c = ctx.current; if (!c || c.walk) return;
    const { hit, any } = pick(e);
    const target = hit ? new THREE.Box3().setFromObject(hit.object.parent && hit.object.parent.userData.pick ? hit.object.parent : hit.object).getCenter(new THREE.Vector3()) : any ? any.point : null;
    if (!target) return;
    const dir = new THREE.Vector3().subVectors(c.camera.position, c.controls.target).normalize();
    const dist = hit ? 3.5 : 8;
    c.fly = { t0: performance.now(), p0: c.camera.position.clone(), p1: target.clone().addScaledVector(dir, dist), t0v: c.controls.target.clone(), t1: target.clone() };
  }
  const pad = (k, on) => { const c = ctx.current; if (c) c.keys[k] = on; };

  return (
    <div className="view3d" style={{ display: active ? 'block' : 'none' }}>
      <div ref={wrap} className="view3d-canvas" onPointerDown={onDown} onPointerMove={onMoveEv} onPointerUp={onUp} onPointerLeave={onUp} onDoubleClick={onDbl} onContextMenu={(e) => e.preventDefault()} />
      <div className="v3-cams">
        {[['foh', 'FOH'], ['stage', 'Stage'], ['guest', 'Guest'], ['top', 'Top'], ['corner', 'Corner']].map(([id, label]) => <button key={id} className="btn small" onClick={() => preset(id)}>{label}</button>)}
        <button className={'btn small' + (walk ? ' primary' : '')} onClick={() => setWalkMode(!walk)}>{walk ? 'Stop walking' : '🚶 Walk'}</button>
      </div>
      {walk && (
        <div className="v3-pad" aria-label="Walk controls">
          {[['padF', '▲', 'Forward'], ['padL', '◀', 'Left'], ['padB', '▼', 'Back'], ['padR', '▶', 'Right']].map(([k, ch, label]) => (
            <button key={k} className={'v3-' + k} aria-label={label} onPointerDown={(e) => { e.stopPropagation(); pad(k, true); }} onPointerUp={() => pad(k, false)} onPointerLeave={() => pad(k, false)}>{ch}</button>
          ))}
        </div>
      )}
      <div className="v3-help">{hint || 'Drag = orbit · Right-drag / 2 fingers = pan · Scroll / pinch = zoom · Double-click = fly to item · Drag an item to move it'}</div>
    </div>
  );
}
