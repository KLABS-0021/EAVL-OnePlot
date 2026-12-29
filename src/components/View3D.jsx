// 3D view of the whole venue (built from the 2D layout).
// Smooth by design: it only redraws when something changes, drags move just that item,
// beams are reused, and Quality (Smooth / Best) sets the resolution.
// Editing: click an item, then Move · Rotate · Height · Scale (handles on the item), right-click / long-press for the menu.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildPixelStrips, updatePixel } from '../three/pixel3d.js';
import { buildRoom, buildSeating, buildLx, buildSound, buildLed, buildUtil, buildBeams, hideBeams, settings3d, floorAt, walkFloorAt, wallBottom, houseLevel, buildHouse } from '../three/build.js';
import { hangHeight } from '../model/showlight.js';
import { roomPolygon, pointInPolygon, stageRect } from '../model/project.js';
import { wallSpec } from '../model/led.js';
import { numbersOf } from '../model/transform.js';
import { trussMid, onTruss } from '../model/truss.js';
import { applyFade } from '../three/fade.js';
import { useSettings, setSettings } from '../store/settings.js';
import { currentKeys } from '../store/shortcuts.js';
import { loadModel, placeModel } from '../three/refModel.js';
import { itemType } from '../model/items.js';

const isTouch = () => typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
const getPref = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const setPref = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };
const snap = (n) => Math.round(n * 10) / 10;
const fmt = (n) => (Math.round(n * 100) / 100).toString();
const same = (a, b) => a && b && a.kind === b.kind && a.id === b.id;

export const TOOLS = [['move', 'Move', 'M'], ['rotate', 'Rotate', 'R'], ['height', 'Height', 'H'], ['scale', 'Scale', 'S']];
const toolOk = (tool, n) => !!n && (tool === 'move' ? n.x !== undefined : tool === 'rotate' ? n.rot !== undefined : tool === 'height' ? n.elev !== undefined : n.w !== undefined || n.d !== undefined || n.tall !== undefined);

function ToolIcon({ id }) {
  const p = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  if (id === 'move') return <svg {...p}><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" /></svg>;
  if (id === 'rotate') return <svg {...p}><path d="M20 12a8 8 0 1 1-2.3-5.6" /><path d="M20 4v5h-5" /></svg>;
  if (id === 'height') return <svg {...p}><path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4M4 21h16" /></svg>;
  return <svg {...p}><rect x="3" y="11" width="10" height="10" rx="1" /><path d="M13 11V3h8v8h-8M16 8l5-5M17 3h4v4" /></svg>;
}

const MODEL_T = { kind: 'model', id: 'model' };

export default function View3D(props) {
  const { active, project, fixtures, seating, soundLib, ledLib, sel: selIn, multi = [], modelMove = false, fade = {}, showLight, clock, cmd, numOpts, ledVideo = null } = props;
  const sel = modelMove ? MODEL_T : selIn; // placing the SketchUp model: the tools work on the model
  const wrap = useRef(null);
  const ctx = useRef(null);
  const [walk, setWalk] = useState(false);
  const [hint, setHint] = useState('');
  const [tool, setTool] = useState('move');
  const [live, setLive] = useState(''); // numbers shown while a tool is being dragged
  const appSet = useSettings();
  const quality = appSet.quality3d || getPref('oneplot:3dquality', isTouch() ? 'smooth' : 'best');
  const setQuality = (q) => setSettings({ quality3d: q });
  const [menuOpen, setMenuOpen] = useState(null); // 'view' | 'gear'
  const [hover, setHover] = useState(null); // { x, y, text } tag under the mouse
  const [focused, setFocused] = useState(''); // name of the item the camera is locked on
  const [fpsOn, setFpsOn] = useState(() => getPref('oneplot:fps', '0') === '1');
  const [fps, setFps] = useState(0);
  const s = settings3d(project);
  const latest = useRef(props);
  latest.current = modelMove ? { ...props, sel } : props;
  const [modelTick, setModelTick] = useState(0); // the 3D model was read and placed
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const fpsRef = useRef(fpsOn);
  fpsRef.current = fpsOn;
  const dirty = () => { if (ctx.current) ctx.current.dirty = true; };

  // ---------- set up once ----------
  useEffect(() => {
    const el = wrap.current;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    // film-like colour (soft highlights) and a soft studio reflection for metal, glass and screens
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    try { const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.35; pm.dispose(); } catch { /* old GPU: no reflections */ }
    scene.background = new THREE.Color('#151922');
    const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 900);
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
    ['room', 'house', 'model', 'seating', 'lx', 'sound', 'led', 'util', 'pixel', 'beams', 'labels', 'sel'].forEach((k) => { groups[k] = new THREE.Group(); scene.add(groups[k]); });
    const c = { renderer, scene, camera, controls, groups, hemi, sun, keys: {}, raf: 0, fly: null, drag: null, look: null, dirty: true, frames: 0, fpsT: performance.now(), ptrs: new Set() };
    controls.addEventListener('change', () => { c.dirty = true; });
    // Move / Rotate / Height / Scale handles
    const tc = new TransformControls(camera, renderer.domElement);
    tc.setSize(isTouch() ? 1.25 : 0.95);
    ['gizmo', 'picker'].forEach((k) => { const g = tc._gizmo && tc._gizmo[k] && tc._gizmo[k].rotate; if (g) g.children.filter((h) => h.name === 'E' || h.name === 'XYZE').forEach((h) => g.remove(h)); }); // turn around the vertical axis only
    scene.add(tc.getHelper());
    tc.addEventListener('change', () => { c.dirty = true; });
    tc.addEventListener('dragging-changed', (e) => { controls.enabled = !e.value && !c.walk; });
    tc.addEventListener('mouseDown', () => tcStart());
    tc.addEventListener('objectChange', () => tcChange());
    tc.addEventListener('mouseUp', () => tcEnd());
    c.tc = tc;
    // screen position of a 3D point (used by the automatic tests)
    c.toScreen = (x, y, z) => { const v = new THREE.Vector3(x, y, z).project(camera); const r = renderer.domElement.getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; };
    window.__oneplot3d = c;
    ctx.current = c;
    const resize = () => { const w = el.clientWidth || 800, h = el.clientHeight || 600; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); c.dirty = true; };
    c.resize = resize;
    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    fitView(true);
    return () => { ro.disconnect(); cancelAnimationFrame(c.raf); tc.detach(); tc.dispose(); controls.dispose(); renderer.dispose(); el.removeChild(renderer.domElement); ctx.current = null; };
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
  }, [quality, appSet.aimDots]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setPref('oneplot:fps', fpsOn ? '1' : '0'), [fpsOn]);
  // SketchUp / 3D model as a see-through guide (loaded once, placed again when its settings change)
  const modelInfo = project.view3d && project.view3d.model;
  useEffect(() => {
    const c = ctx.current; if (!c) return undefined;
    let off = false;
    if (!modelInfo) { c.groups.model.clear(); dirty(); if (props.onModelInfo) props.onModelInfo(null); return undefined; }
    loadModel(modelInfo).then((loaded) => {
      if (off || !ctx.current) return;
      const r = placeModel(c.groups.model, loaded, modelInfo); setModelTick((n) => n + 1);
      if (props.onModelInfo) props.onModelInfo(loaded ? { ...(r || {}), ok: true } : { ok: false, missing: true });
      dirty();
    }).catch((err) => { if (!off && props.onModelInfo) props.onModelInfo({ ok: false, error: String(err && err.message || err) }); });
    return () => { off = true; };
  }, [JSON.stringify(modelInfo)]); // eslint-disable-line react-hooks/exhaustive-deps
  // a picture finished loading (LED key visual): draw again
  useEffect(() => { const f = () => dirty(); window.addEventListener('oneplot:redraw', f); return () => window.removeEventListener('oneplot:redraw', f); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- rebuild parts only when their own data changes ----------
  const v3 = project.view3d || {};
  const roomKey = JSON.stringify([project.venue, project.items, { ...v3, house: 0, downlights: 0, fade: 0 }]); // house lights have their own key
  const houseKey = JSON.stringify([roomPolygon(project.venue), v3.house, v3.downlights, v3.wallH]);
  const aims = (project.lx.show && project.lx.show.state) || {};
  const lxKey = JSON.stringify([fixtures.map((f) => [f.key, f.placed, f.libId, f.type, f.name, aims[f.key] ? [Math.round(aims[f.key].ax * 10), Math.round(aims[f.key].ay * 10), aims[f.key].az] : null]), project.lx.trusses]);
  // hand-edited tables that are selected are built as their own objects, so they can be moved / turned / resized
  const tableSel = [...(sel && sel.kind === 'table' ? [sel.id] : []), ...multi.filter((m) => m.kind === 'table').map((m) => m.id)].join(',');
  useEffect(() => { const c = ctx.current; if (c) { buildRoom(c.groups.room, project, s); dirty(); } }, [roomKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = ctx.current; if (c) { buildSeating(c.groups.seating, project, seating, s, new Set(tableSel ? tableSel.split(',') : [])); dirty(); } }, [seating, roomKey, project.info.pax, tableSel]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = ctx.current; if (c) { buildLx(c.groups.lx, project, fixtures, s); dirty(); } }, [lxKey, roomKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = ctx.current; if (c) { buildSound(c.groups.sound, project, soundLib, s); dirty(); } }, [project.sound, soundLib, roomKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = ctx.current; if (c) { c.videoOn = buildLed(c.groups.led, project, ledLib, s, ledVideo); dirty(); } }, [project.led, ledLib, roomKey, ledVideo]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = ctx.current; if (c) { buildUtil(c.groups.util, project, s); dirty(); } }, [project.util, project.sound.cables, roomKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = ctx.current; if (c) { c.groups.util.visible = !!props.showUtil && (fade.util ?? 1) > 0; dirty(); } }, [props.showUtil, fade.util]); // eslint-disable-line react-hooks/exhaustive-deps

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
    project.lx.trusses.forEach((t) => { const m = trussMid(t); add(t.name, m.x, (Number(t.trim) || 6) + (t.kind === 'circle' ? 0.4 : 0.4), m.y + (t.kind === 'circle' ? -t.len / 2 : 0)); });
    project.sound.items.filter((it) => it.kind === 'speaker' || it.kind === 'console').forEach((it) => add(it.name || (it.kind === 'console' ? 'FOH' : 'Speaker'), it.x, it.mount === 'flown' ? (Number(it.height) || 8) + 0.5 : 2.6, it.y, '#0E9384'));
    project.led.walls.forEach((w) => { const sp = wallSpec(w, ledLib); add(`${w.name} · ${sp.widthM}×${sp.heightM} m`, w.x, wallBottom(project, s, w) + (sp.heightM || 1) + 0.4, w.y, '#7A5AF8'); });
    dirty();
  }, [lxKey, project.sound, project.led, roomKey, s.labels]); // eslint-disable-line react-hooks/exhaustive-deps

  // SHOW LIGHT: beams follow the animation clock directly (no React re-render per frame)
  useEffect(() => {
    const c = ctx.current; if (!c) return undefined;
    const hl = houseLevel(settings3d(project)) / 100; // house lights light the dark show room
    c.hemi.intensity = showLight ? 0.08 + 1.1 * hl : 1.7; c.sun.intensity = showLight ? 0.02 + 0.35 * hl : 1.1;
    c.scene.environmentIntensity = showLight ? 0.04 + 0.3 * hl : 0.35; // reflections dim with the room
    c.groups.labels.visible = !showLight; // names hidden for a clean show picture
    c.scene.background = new THREE.Color(showLight ? '#05070D' : '#151922');
    // a dark room for the show: no floor grid, room outlines dimmed so the light is what you see
    if (c.grid) c.grid.visible = !showLight;
    c.groups.room.traverse((o) => {
      if (!o.isLineSegments || !o.material || !o.material.color) return;
      if (o.material.userData.c0 === undefined) o.material.userData.c0 = o.material.color.getHex();
      o.material.color.set(showLight ? '#1C2333' : o.material.userData.c0);
    });
    // turning SHOW LIGHT on moves to the audience view (like a lighting visualiser); off goes back to the whole room
    if (c.lastShow !== undefined && c.lastShow !== showLight) { if (showLight) preset('show'); else fitView(); }
    c.lastShow = showLight;
    const draw = (t) => {
      const P = latest.current;
      if (P.showLight) buildBeams(c.groups.beams, P.project, P.fixtures, settings3d(P.project), t, c.quality); else hideBeams(c.groups.beams);
      c.dirty = true;
    };
    draw(clock ? clock.t : null);
    return clock && showLight ? clock.sub(draw) : undefined;
  }, [showLight, lxKey, project.lx.show, roomKey, clock]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pixel tab: LED tape strips, recoloured ~30 times a second while the 3D view is on screen
  const pixKey = JSON.stringify(project.pixel || null);
  useEffect(() => { const c = ctx.current; if (c) { buildPixelStrips(c.groups.pixel, project, { draft: props.pixelDraft, selId: props.editPixel ? props.pixSel : null }); updatePixel(c.groups.pixel, 0, latest.current.pixelCtx || {}); dirty(); } }, [pixKey, props.pixelDraft, props.pixSel, props.editPixel]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasPixels = !!(project.pixel && project.pixel.strips && project.pixel.strips.length);
  const pixelLive = !!(props.editPixel || showLight || (props.pixelCtx && props.pixelCtx.songT !== undefined)); // the Pixel tab, SHOW LIGHT or the music show
  useEffect(() => {
    const c = ctx.current; if (!c || !active || !hasPixels || !pixelLive) return undefined; // only while it is being shown
    let raf = 0, last = 0; const t0 = performance.now();
    const tick = (now) => {
      if (now - last > 33) {
        last = now;
        const pc = latest.current.pixelCtx || {};
        updatePixel(c.groups.pixel, pc.songT ?? (now - t0) / 1000, pc);
        c.dirty = true;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, hasPixels, pixelLive]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { const c = ctx.current; if (c) { buildHouse(c.groups.house, project, s); c.groups.house.traverse((o) => { if (o.userData.housePools) o.visible = !!showLight; }); dirty(); } }, [houseKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // SHOW LIGHT extras: house-light pools on the floor, LED walls glowing onto the room (with shadows on Best)
  const [ledTick, setLedTick] = useState(0);
  useEffect(() => { const f = () => setLedTick((n) => n + 1); window.addEventListener('oneplot:ledcolour', f); return () => window.removeEventListener('oneplot:ledcolour', f); }, []);
  useEffect(() => { const c = ctx.current; if (c && ledTick) { buildLed(c.groups.led, project, ledLib, s, ledVideo); dirty(); } }, [ledTick]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const c = ctx.current; if (!c) return;
    const glows = [];
    c.groups.house.traverse((o) => { if (o.userData.housePools) o.visible = !!showLight; });
    // lights stay in the scene (intensity 0 when off) so turning SHOW LIGHT on does not recompile every shader
    c.groups.led.traverse((o) => { if (o.isSpotLight && o.userData.ledGlow) { o.visible = true; o.intensity = showLight ? o.userData.ledGlow.power : 0; glows.push(o); } });
    const shadows = !!showLight && glows.length > 0 && c.quality === 'best';
    c.renderer.shadowMap.enabled = shadows; c.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    c.renderer.shadowMap.autoUpdate = false; c.renderer.shadowMap.needsUpdate = true; // the room does not move: draw the shadows once per change
    const biggest = glows.reduce((b, gl) => (!b || gl.userData.ledGlow.power > b.userData.ledGlow.power ? gl : b), null);
    glows.forEach((gl) => { gl.castShadow = shadows && gl === biggest; }); // only the main wall throws shadows
    if (shadows) {
      // the stage, items and gear throw shadows; the crowd only receives them (thousands of people would be too heavy)
      [c.groups.room, c.groups.sound, c.groups.lx].forEach((grp) => grp.traverse((o) => { if (o.isMesh && !o.userData.housePools) { o.castShadow = true; o.receiveShadow = true; } }));
      c.groups.seating.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    }
    c.dirty = true;
  }, [showLight, roomKey, project.led, ledLib, seating, ledTick, quality]); // eslint-disable-line react-hooks/exhaustive-deps

  // see-through level of each department
  useEffect(() => { const c = ctx.current; if (c) { c.fade = fade; dirty(); } }, [JSON.stringify(fade)]); // eslint-disable-line react-hooks/exhaustive-deps
  // selection boxes (they follow an item while you drag it)
  useEffect(() => {
    const c = ctx.current; if (!c) return;
    c.groups.sel.clear();
    const ids = new Set([...(sel ? [sel.kind + ':' + sel.id] : []), ...multi.map((m) => m.kind + ':' + m.id)]);
    ['lx', 'sound', 'led', 'room', 'seating', 'util'].forEach((k) => c.groups[k].children.forEach((o) => {
      const p = o.userData.pick;
      if (p && ids.has(p.kind + ':' + p.id)) c.groups.sel.add(new THREE.BoxHelper(o, '#1F5FD6'));
    }));
    dirty();
  }, [sel, multi, lxKey, project.sound, project.led, project.util, roomKey, seating, tableSel]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- the handles of the chosen tool, on the selected item ----------
  const single = sel && !(multi.length > 1) ? sel : null;
  const nums = single ? numbersOf(project, single, numOpts) : null;
  useEffect(() => {
    const c = ctx.current; if (!c) return;
    const tc = c.tc;
    const root = single && !walk && active ? findRoot(single) : null;
    // Move = grab the item itself (no handles in the way); Rotate / Height / Scale use handles
    if (!root || (tool === 'move' && !modelMove) || !toolOk(tool, nums)) { if (tc.object) tc.detach(); c.dirty = true; return; }
    if (tc.object !== root) tc.attach(root);
    tc.showX = true; tc.showY = true; tc.showZ = true;
    tc.setTranslationSnap(null); tc.setRotationSnap(null); tc.setScaleSnap(null);
    if (tool === 'move') { tc.setMode('translate'); tc.setSpace('world'); tc.showY = false; tc.setTranslationSnap(0.1); }
    else if (tool === 'height') { tc.setMode('translate'); tc.setSpace('world'); tc.showX = false; tc.showZ = false; tc.setTranslationSnap(0.05); }
    else if (tool === 'rotate') { tc.setMode('rotate'); tc.setSpace('world'); tc.showX = false; tc.showZ = false; tc.setRotationSnap(THREE.MathUtils.degToRad(nums.rotStep || 15)); }
    else { tc.setMode('scale'); tc.setSpace('local'); tc.showX = nums.w !== undefined; tc.showY = nums.tall !== undefined; tc.showZ = nums.d !== undefined; }
    c.dirty = true;
  }, [single && single.kind, single && single.id, tool, walk, active, modelTick, modelMove, lxKey, project.sound, project.led, project.util, roomKey, seating, tableSel]); // eslint-disable-line react-hooks/exhaustive-deps

  function tcStart() {
    const c = ctx.current, P = latest.current, o = c.tc.object; if (!o) return;
    const t = P.sel;
    c.tcS = { t, o, pos: o.position.clone(), quat: o.quaternion.clone(), scale: o.scale.clone(), n: numbersOf(P.project, t, P.numOpts), mode: toolRef.current, roots: rootsFor([t]).filter((r) => r.o !== o), result: null };
  }
  function tcChange() {
    const c = ctx.current, S = c && c.tcS; if (!S) return;
    const { o, n } = S;
    if (S.mode === 'move') {
      const dx = o.position.x - S.pos.x, dz = o.position.z - S.pos.z;
      S.roots.forEach((r) => { r.o.position.x = r.start.x + dx; r.o.position.z = r.start.z + dz; });
      setLive(`X ${fmt(n.x + dx)} · Y ${fmt(n.y + dz)} m`);
    } else if (S.mode === 'height') {
      let dy = o.position.y - S.pos.y;
      if (n.elev + dy < 0) { dy = -n.elev; o.position.y = S.pos.y + dy; }
      S.roots.forEach((r) => { r.o.position.y = r.start.y + dy; });
      setLive(`${(n.labels && n.labels.elev) || 'Height'} ${fmt(n.elev + dy)} m`);
    } else if (S.mode === 'rotate') {
      const dq = o.quaternion.clone().multiply(S.quat.clone().invert());
      let deg = THREE.MathUtils.radToDeg(2 * Math.atan2(dq.y, dq.w));
      deg = ((deg + 540) % 360) - 180;
      S.deg = deg;
      const r = S.t.kind === 'sitem' ? n.rot + deg : n.rot - deg;
      setLive(`Rotation ${Math.round(((r % 360) + 360) % 360)}°`);
    } else if (S.mode === 'scale') {
      const res = {};
      [['x', 'w'], ['y', 'tall'], ['z', 'd']].forEach(([a, f]) => {
        if (n[f] === undefined) return;
        const base = n[f], step = n.steps[f] || 0.1, min = n.min[f] || step;
        const m = base * (o.scale[a] / S.scale[a]);
        const v = Math.max(min, base + Math.round((m - base) / step) * step);
        o.scale[a] = S.scale[a] * (v / base);
        res[f] = Math.round(v * 1000) / 1000;
      });
      if (n.uniform) { const k = o.scale.x / S.scale.x; o.scale.z = S.scale.z * k; if (S.t.kind === 'screen') o.scale.y = S.scale.y * k; }
      S.result = res;
      const L = n.labels || {};
      setLive(Object.entries(res).map(([f, v]) => `${L[f] || { w: 'Width', d: 'Depth', tall: 'Height' }[f]} ${fmt(v)} m`).join(' · '));
    }
    c.groups.sel.children.forEach((h) => h.update && h.update());
  }
  function tcEnd() {
    const c = ctx.current, S = c && c.tcS; if (!S) return;
    c.tcS = null; setLive('');
    const P = latest.current, { o, n, t } = S;
    if (S.mode === 'move') {
      const dx = o.position.x - S.pos.x, dz = o.position.z - S.pos.z;
      if (Math.abs(dx) + Math.abs(dz) > 1e-6) { if (t.kind === 'model') P.onSet(t, { x: snap(n.x + dx), y: snap(n.y + dz) }); else { P.onMove(t, snap(n.x + dx), snap(n.y + dz)); P.onCommit(t); } }
    } else if (S.mode === 'height') {
      const dy = o.position.y - S.pos.y;
      if (Math.abs(dy) > 1e-6) P.onSet(t, { elev: Math.round((n.elev + dy) * 100) / 100 });
    } else if (S.mode === 'rotate') {
      if (S.deg) P.onSet(t, { rot: Math.round(t.kind === 'sitem' ? n.rot + S.deg : n.rot - S.deg) });
    } else if (S.mode === 'scale' && S.result) P.onSet(t, S.result);
    resetLater([{ o, start: S.pos, quat: S.quat, scale: S.scale }, ...S.roots]);
  }
  // If nothing changed in the layout (e.g. snapped back to the same value), put the item back where it was.
  function resetLater(list) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const c = ctx.current; if (!c) return;
      list.forEach((r) => { if (!r.o.parent) return; r.o.position.copy(r.start); if (r.quat) r.o.quaternion.copy(r.quat); if (r.scale) r.o.scale.copy(r.scale); });
      c.groups.sel.children.forEach((h) => h.update && h.update());
      c.dirty = true;
    }));
  }

  // floor grid (Settings → Grid)
  useEffect(() => {
    const c = ctx.current; if (!c) return;
    if (c.grid) { c.scene.remove(c.grid); c.grid.geometry.dispose(); c.grid.material.dispose(); c.grid = null; }
    if (appSet.grid.show) {
      const v = project.venue, gs = appSet.grid.size || 1;
      const size = Math.ceil((Math.max(v.width, v.length) + 4) / gs) * gs;
      const div = Math.min(400, Math.round(size / gs));
      const grid = new THREE.GridHelper(size, div, '#AEB6C2', '#CDD3DB');
      grid.material.transparent = true; grid.material.opacity = 0.55; grid.material.depthWrite = false;
      grid.position.set(v.width / 2, 0.012, v.length / 2);
      grid.visible = !latest.current.showLight;
      c.scene.add(grid); c.grid = grid;
    }
    c.dirty = true;
  }, [appSet.grid.show, appSet.grid.size, roomKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Focus: lock the camera on one item (F). It orbits around it and follows it when it moves.
  const centerOf = (o) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
  function focusOn(t) {
    const c = ctx.current; if (!c) return;
    const root = findRoot(t);
    if (!root) return;
    if (c.walk) setWalkMode(false);
    const box = new THREE.Box3().setFromObject(root);
    const center = box.getCenter(new THREE.Vector3());
    const r = Math.max(1.2, box.getSize(new THREE.Vector3()).length() / 2);
    const dirV = new THREE.Vector3().subVectors(c.camera.position, c.controls.target).normalize();
    c.focus = { t, last: center.clone() };
    moveCamera(center.clone().addScaledVector(dirV, r * 3), center, false);
    setFocused(labelOf(t).split(' · ')[0]);
  }
  function unfocus() { const c = ctx.current; if (c) c.focus = null; setFocused(''); }
  function followFocus(c) {
    const root = findRoot(c.focus.t);
    if (!root) { c.focus = null; setFocused(''); return; }
    const center = centerOf(root);
    const d = center.clone().sub(c.focus.last);
    if (d.lengthSq() > 1e-6) { c.camera.position.add(d); c.controls.target.add(d); c.focus.last = center; c.dirty = true; }
  }

  // ---------- one-click client video: the camera flies through the room while the looks play ----------
  function startRecord(cmd) {
    const c = ctx.current; if (!c || c.recording) return;
    const types = cmd.audio
      ? ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']
      : ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
    const mime = typeof MediaRecorder !== 'undefined' ? types.find((t) => MediaRecorder.isTypeSupported(t)) : null;
    if (!mime) { if (cmd.onDone) cmd.onDone(null, null, 'This browser cannot record video. Try Chrome or Safari.'); return; }
    const p = latest.current.project, v = p.venue, s3 = settings3d(p);
    const sr = stageRect(v), cx = v.width / 2, front = sr ? sr.front : 3, scx = sr ? sr.cx : cx, sh = s3.stageH;
    const big = Math.max(v.width, v.length);
    // the path: high over the room → down to the back → glide in to a good seat → round to the side → on stage looking out → the show view
    const keys = [
      { p: [cx, big * 0.8 + 4, v.length + big * 0.3], t: [cx, 0, v.length * 0.45] },
      { p: [cx + v.width * 0.3, 6, v.length + 1], t: [scx, sh + 1.5, front] },
      { p: [scx - v.width * 0.15, sh + 2.2, front + Math.max(7, (v.length - front) * 0.5)], t: [scx, sh + 2, sr ? sr.y + sr.h * 0.4 : 2] },
      { p: [Math.min(v.width - 1.5, scx + v.width * 0.35), sh + 3, front + 3], t: [scx, sh + 1.6, sr ? sr.cy : 3] },
      { p: [scx, sh + 1.7, sr ? sr.y + sr.h * 0.6 : 3], t: [scx, 1.6, v.length * 0.7] },
      { p: [scx, sh + 2.6, Math.min(v.length + 2, front + Math.max(9, (v.length - front) * 0.8))], t: [scx, sh + 2.2, sr ? sr.y + sr.h * 0.35 : 2] },
    ];
    const curve = (k) => new THREE.CatmullRomCurve3(keys.map((x) => new THREE.Vector3(...x[k])), false, 'centripetal');
    const canvas = c.renderer.domElement;
    const old = { w: canvas.clientWidth, h: canvas.clientHeight, ratio: c.renderer.getPixelRatio(), aspect: c.camera.aspect, labels: c.groups.labels.visible, sel: c.groups.sel.visible };
    c.renderer.setPixelRatio(1); c.renderer.setSize(1920, 1080, false); c.camera.aspect = 16 / 9; c.camera.updateProjectionMatrix();
    c.groups.labels.visible = false; c.groups.sel.visible = false;
    // nothing of the editor in the film: no handles, hover box or grid
    const helper = c.tc.getHelper(); old.helper = helper.visible; helper.visible = false;
    if (c.hoverBox) { c.scene.remove(c.hoverBox); c.hoverBox.geometry.dispose(); c.hoverBox = null; }
    old.grid = c.grid ? c.grid.visible : false; if (c.grid) c.grid.visible = false;
    const stream = canvas.captureStream(30);
    // sound: the song or sound file plays (you hear it too) and goes into the video, fading out at the end
    let snd = null;
    if (cmd.audio && cmd.audio.url) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        const el = new Audio(cmd.audio.url); el.preload = 'auto';
        const ac = new AC(), src = ac.createMediaElementSource(el), gain = ac.createGain(), dest = ac.createMediaStreamDestination();
        src.connect(gain); gain.connect(dest); gain.connect(ac.destination);
        dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
        snd = { el, ac, gain };
      } catch { snd = null; }
    }
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 10_000_000, ...(snd ? { audioBitsPerSecond: 192_000 } : {}) });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      if (snd) { try { snd.el.pause(); snd.ac.close(); } catch { /* already closed */ } }
      if (cmd.audio && cmd.audio.revoke) URL.revokeObjectURL(cmd.audio.url);
      c.renderer.setPixelRatio(old.ratio); c.renderer.setSize(old.w, old.h, false); c.camera.aspect = old.aspect; c.camera.updateProjectionMatrix();
      c.groups.labels.visible = old.labels; c.groups.sel.visible = old.sel; c.tc.getHelper().visible = old.helper; if (c.grid) c.grid.visible = old.grid; c.controls.enabled = true; c.dirty = true;
      if (cmd.onDone) cmd.onDone(new Blob(chunks, { type: mime.split(';')[0] }), mime.includes('mp4') ? 'mp4' : 'webm');
    };
    const r0 = { t0: performance.now() + 1e9, secs: cmd.secs || 30, pos: curve('p'), tgt: curve('t'), rec, onTick: cmd.onTick, snd };
    c.recording = r0;
    c.controls.enabled = false; c.fly = null; c.focus = null;
    if (c.walk) setWalkMode(false);
    const begin = () => { if (c.recording !== r0) return; r0.t0 = performance.now(); rec.start(500); };
    if (!snd) { begin(); return; }
    // wait for the sound to be ready, start it at the right place, then start filming
    const ready = new Promise((res) => { if (snd.el.readyState >= 1) res(); else { snd.el.addEventListener('loadedmetadata', res, { once: true }); setTimeout(res, 4000); } });
    ready.then(() => { try { snd.el.currentTime = Number(cmd.audio.start) || 0; } catch { /* starts at 0 */ } return snd.ac.resume(); })
      .then(() => snd.el.play()).then(begin, begin);
  }
  function recordStep(c, now) {
    const r = c.recording, u = Math.max(0, Math.min(1, (now - r.t0) / 1000 / r.secs));
    if (r.snd) r.snd.gain.gain.value = Math.max(0, Math.min(1, (r.secs - (now - r.t0) / 1000) / 2)); // fade the sound out over the last 2 s
    const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2; // ease in and out
    c.camera.position.copy(r.pos.getPoint(e)); c.camera.lookAt(r.tgt.getPoint(e)); c.controls.target.copy(r.tgt.getPoint(e));
    c.dirty = true;
    if (r.onTick) r.onTick(u);
    if (u >= 1) { c.recording = null; setTimeout(() => r.rec.state !== 'inactive' && r.rec.stop(), 300); }
  }
  useEffect(() => () => { const c = ctx.current; if (c && c.recording) { const r = c.recording; c.recording = null; try { r.rec.stop(); } catch { /* already stopped */ } } }, []);
  function stopRecord() { const c = ctx.current; if (c && c.recording) { const r = c.recording; c.recording = null; if (r.rec.state !== 'inactive') r.rec.stop(); else r.rec.onstop(); } } // stopped before filming began: still tidy up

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
      if (c.recording) recordStep(c, now);
      if (c.focus && !c.fly) followFocus(c);
      if (c.walk) walkStep(c, dt); else if (!c.recording) c.controls.update();
      if (c.videoOn && now - (c.lastVid || 0) > 33) { c.lastVid = now; c.dirty = true; } // a playing video on the LED: ~30 frames a second
      if (c.dirty) { applyFade(c.groups, c.fade); c.renderer.render(c.scene, c.camera); c.dirty = false; c.frames += 1; }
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
    // climb only by the steps: a jump of more than a step (e.g. straight up the stage front) stops you
    const s3 = settings3d(pr);
    const here = walkFloorAt(pr, s3, c.camera.position.x, c.camera.position.z), there = walkFloorAt(pr, s3, next.x, next.z);
    if (there - here > 0.3) return;
    const want = there + 1.6;
    next.y = c.camera.position.y + (want - c.camera.position.y) * Math.min(1, dt * 12); // ease up / down each step
    c.camera.position.copy(next);
    c.dirty = true;
  }

  // ---------- camera: fit the whole room, presets, walk ----------
  function moveCamera(pos, target, instant) {
    const c = ctx.current; if (!c) return;
    if (instant || !latest.current.active) { c.fly = null; c.camera.position.copy(pos); c.controls.target.copy(target); c.controls.update(); c.dirty = true; return; }
    c.fly = { t0: performance.now(), p0: c.camera.position.clone(), p1: pos, t0v: c.controls.target.clone(), t1: target };
  }
  // The whole room on screen, seen from behind the audience and a little above.
  function fitView(instant) {
    const c = ctx.current; if (!c) return;
    if (c.walk) setWalkMode(false);
    c.resize();
    const p = latest.current.project, v = p.venue, s3 = settings3d(p);
    const target = new THREE.Vector3(v.width / 2, s3.wallH * 0.2, v.length / 2);
    const el = 0.62;
    const dir = new THREE.Vector3(0, Math.sin(el), Math.cos(el));
    const corners = [];
    [0, v.width].forEach((x) => [0, s3.wallH].forEach((y) => [0, v.length].forEach((z) => corners.push(new THREE.Vector3(x, y, z)))));
    const cam = c.camera.clone();
    const fits = (d) => {
      cam.position.copy(target).addScaledVector(dir, d); cam.lookAt(target); cam.updateMatrixWorld(true);
      return corners.every((k) => { const q = k.clone().project(cam); return q.z < 1 && Math.abs(q.x) <= 0.92 && Math.abs(q.y) <= 0.86; });
    };
    let lo = 1, hi = 800;
    for (let i = 0; i < 32; i++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; }
    moveCamera(target.clone().addScaledVector(dir, hi), target, instant);
  }
  function preset(name, instant) {
    const c = ctx.current; if (!c) return;
    const p = latest.current.project, v = p.venue, s3 = settings3d(p);
    const st = v.stage && v.stage.w ? { h: v.stage.d } : null;
    const cx = v.width / 2;
    const sr = stageRect(v);
    const front = sr ? sr.front : 3, scx = sr ? sr.cx : cx;
    const views = {
      // the show seen from a good audience seat: centre, a little raised, the whole stage and rig in frame
      show: { pos: [scx, s3.stageH + 2.6, Math.min(v.length + 2, front + Math.max(9, (v.length - front) * 0.8))], target: [scx, s3.stageH + 2.2, sr ? sr.y + sr.h * 0.35 : 2] },
      foh: { pos: [cx, 4.5, v.length + 4], target: [cx, 1.5, st ? st.h : 3] },
      stage: { pos: [cx, s3.stageH + 1.7, st ? st.h - 0.5 : 2], target: [cx, 1.2, v.length * 0.7] },
      top: { pos: [cx, Math.max(v.width, v.length) * 1.25, v.length / 2 + 0.01], target: [cx, 0, v.length / 2] },
      guest: { pos: [cx + v.width * 0.18, 1.2, v.length * 0.65], target: [cx, 2, st ? st.h / 2 : 2] },
      corner: { pos: [-4, v.length * 0.9, v.length + 6], target: [cx, 0, v.length / 2] },
      // bird's-eye: high above the back of the room, the whole room and stage in view (key O)
      bird: { pos: [cx, Math.max(v.width, v.length) * 0.85 + 4, v.length + Math.max(v.width, v.length) * 0.35], target: [cx, 0, v.length * 0.45] },
    };
    const vw = views[name] || views.foh;
    if (c.walk) setWalkMode(false);
    moveCamera(new THREE.Vector3(...vw.pos), new THREE.Vector3(...vw.target), instant);
  }
  /** Slide the whole view sideways or up / down the room, the same way a Shift-drag does. */
  function slide(key, big) {
    const c = ctx.current; if (!c || c.recording) return;
    const from = c.fly ? c.fly.p1 : c.camera.position, look = c.fly ? c.fly.t1 : c.controls.target;
    const fwd = new THREE.Vector3().subVectors(look, from), step = Math.max(0.3, fwd.length() * (big ? 0.18 : 0.05));
    fwd.y = 0; if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize();
    const mv = key === 'ArrowUp' ? fwd : key === 'ArrowDown' ? fwd.negate() : new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).multiplyScalar(key === 'ArrowRight' ? 1 : -1);
    mv.multiplyScalar(step);
    c.fly = null; c.camera.position.copy(from.clone().add(mv)); c.controls.target.copy(look.clone().add(mv)); c.controls.update(); c.dirty = true;
  }
  function setWalkMode(on) {
    const c = ctx.current; if (!c) return;
    c.walk = on; c.controls.enabled = !on; setWalk(on);
    if (latest.current.onWalk) latest.current.onWalk(on);
    if (on) {
      const p = latest.current.project;
      const pos = c.camera.position.clone();
      if (!pointInPolygon(pos.x, pos.z, roomPolygon(p.venue))) pos.set(p.venue.width / 2, 0, p.venue.length - 1.5);
      pos.y = walkFloorAt(p, settings3d(p), pos.x, pos.z) + 1.6;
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
    if (cmd.type === 'preset' && cmd.name) preset(cmd.name);
    if (cmd.type === 'record') startRecord(cmd);
    if (cmd.type === 'stopRecord') stopRecord();
    if (cmd.type === 'fit') { if (cmd.open && latest.current.showLight) preset('show', true); else fitView(!!cmd.instant); }
    if (cmd.type === 'tool') setTool(cmd.name);
    if (cmd.type === 'focusOn' && cmd.t) focusOn(cmd.t);
    if (cmd.type === 'focus') { const c = ctx.current; const P = latest.current; if (c && c.focus) unfocus(); else if (P.sel) focusOn(P.sel); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cmd]);

  // keys: walk mode, and M / R / H / S for the tools
  useEffect(() => {
    if (!active) return undefined;
    const typing = (e) => /textarea|select/i.test(e.target.tagName) || (/input/i.test(e.target.tagName) && !['checkbox', 'radio', 'file', 'button', 'range', 'color'].includes(e.target.type));
    const k = (e) => e.key.toLowerCase();
    const dn = (e) => {
      const c = ctx.current; if (!c || typing(e)) return;
      c.keys[k(e)] = true;
      if (e.key === 'Escape' && c.walk) setWalkMode(false);
      if (e.key === 'Escape' && c.focus) unfocus();
      if (c.walk && e.key.startsWith('Arrow')) e.preventDefault();
      // nothing selected: the arrows slide the view (Shift = a bigger step)
      const L = latest.current;
      if (!c.walk && e.key.startsWith('Arrow') && !e.defaultPrevented && !L.sel && !((L.multi || []).length > 1) && !document.querySelector('.backdrop')) { e.preventDefault(); slide(e.key, e.shiftKey); }
      // M / R / H / S tools are run by the editor's shortcuts (so changed keys work here too)
    };
    const up = (e) => { const c = ctx.current; if (c) c.keys[k(e)] = false; };
    const blur = () => { const c = ctx.current; if (c) c.keys = {}; };
    window.addEventListener('keydown', dn); window.addEventListener('keyup', up); window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', dn); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- picking, dragging, menu, fly-to ----------
  const ray = useRef(null);
  if (!ray.current) { ray.current = new THREE.Raycaster(); ray.current.params.Line.threshold = 0.04; } // thin truss lines only catch clicks right on them
  function setRay(e) {
    const c = ctx.current; const r = c.renderer.domElement.getBoundingClientRect();
    ray.current.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), c.camera);
    return ray.current.ray.clone();
  }
  /** Where the pointer meets the room: the stage top, a riser, a table, a wall… (else the floor). */
  // Where a ray meets the inside of the room: floor (or the stage / a deck on it), a wall or the ceiling.
  // Returns plan x, y and the height z (null = on the floor or the stage, so the aim follows the surface).
  function roomHit(r) {
    const pr = latest.current.project, s3 = settings3d(pr);
    const W = Number(pr.venue.width) || 30, L = Number(pr.venue.length) || 20, C = Number(s3.wallH) || 6;
    const o = r.origin, dv = r.direction, cands = [];
    const inside = o.x > 0 && o.x < W && o.z > 0 && o.z < L && o.y > 0 && o.y < C;
    const add = (t, n) => {
      if (!(t > 1e-3) || !isFinite(t)) return;
      const x = o.x + dv.x * t, y = o.y + dv.y * t, z = o.z + dv.z * t;
      if (x < -0.01 || x > W + 0.01 || z < -0.01 || z > L + 0.01 || y < -0.01 || y > C + 0.01) return;
      cands.push({ t, n, x, y, z });
    };
    if (Math.abs(dv.y) > 1e-6) { add(-o.y / dv.y, 'floor'); add((C - o.y) / dv.y, 'ceiling'); }
    if (Math.abs(dv.x) > 1e-6) { add(-o.x / dv.x, 'wall'); add((W - o.x) / dv.x, 'wall'); }
    if (Math.abs(dv.z) > 1e-6) { add(-o.z / dv.z, 'wall'); add((L - o.z) / dv.z, 'wall'); }
    if (!cands.length) return null;
    cands.sort((a, b) => a.t - b.t);
    const h = inside ? cands[0] : cands[cands.length - 1]; // from outside (cut-away or bird's eye) the far, inside face
    const cl = (v, hi) => Math.max(0, Math.min(hi, v));
    if (h.n !== 'floor' && h.y > 0.25) return { x: cl(h.x, W), y: cl(h.z, L), z: Math.min(C, h.y) };
    // the floor: if the stage or a deck is higher here, meet its top instead
    let x = h.x, z = h.z;
    for (let i = 0; i < 3; i++) {
      const f = floorAt(pr, s3, x, z); if (f <= 0.01 || Math.abs(dv.y) < 1e-6) break;
      const t = (f - o.y) / dv.y; if (!(t > 0)) break;
      const nx = o.x + dv.x * t, nz = o.z + dv.z * t;
      if (floorAt(pr, s3, nx, nz) < f - 0.01) break; // past the edge of the deck: stay on the floor
      x = nx; z = nz;
    }
    return { x: cl(x, W), y: cl(z, L), z: null };
  }
  function surfaceHit(e) {
    const c = ctx.current; setRay(e);
    const hits = ray.current.intersectObjects([c.groups.room, c.groups.lx, c.groups.led, c.groups.sound], true).filter((h) => h.object.visible && !h.object.isSprite && !h.object.isLine && !h.object.isLineSegments);
    if (hits[0]) return hits[0].point.clone().add(hits[0].face ? hits[0].face.normal.clone().transformDirection(hits[0].object.matrixWorld).multiplyScalar(0.01) : new THREE.Vector3());
    const v = new THREE.Vector3();
    return ray.current.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), v) ? v : null;
  }
  // Library: drop an item onto the 3D floor (or the stage)
  function onDragOverLib(e) { if (latest.current.dragType && e.dataTransfer.types.includes(latest.current.dragType)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }
  function onDropLib(e) {
    const L = latest.current; if (!L.onLibDrop || !L.dragType) return;
    const raw = e.dataTransfer.getData(L.dragType); if (!raw) return;
    e.preventDefault();
    const p = surfaceHit(e);
    if (!p) return;
    let data = null; try { data = JSON.parse(raw); } catch { return; }
    L.onLibDrop(data, p.x, p.z);
  }
  function pick(e) {
    const c = ctx.current;
    const rayObj = setRay(e);
    if (latest.current.modelMove) return { hit: null, t: null, ray: rayObj, any: null }; // placing the model: nothing else moves
    let list = [c.groups.pixel, c.groups.beams, c.groups.lx, c.groups.sound, c.groups.led, c.groups.room];
    if (c.groups.util.visible) list.push(c.groups.util);
    if (latest.current.seating && latest.current.seating.manual) list.push(c.groups.seating);
    list = list.filter((g) => g.visible); // a department faded to 0% can't be clicked
    const hits = ray.current.intersectObjects(list, true);
    const ce = latest.current.canEdit; // only this tab's own things can be picked and moved
    for (const h of hits) {
      if (!h.object.visible) continue;
      if (h.object.userData.pick) { if (ce && !ce(h.object.userData.pick)) continue; return { hit: h, t: h.object.userData.pick, ray: rayObj, any: hits[0] }; }
      const ids = h.object.userData.tableIds;
      if (ids && h.instanceId !== undefined && ids[h.instanceId] && (!ce || ce({ kind: 'table', id: ids[h.instanceId] }))) return { hit: h, t: { kind: 'table', id: ids[h.instanceId] }, ray: rayObj, any: hits[0] };
    }
    return { hit: null, t: null, ray: rayObj, any: hits[0] };
  }
  const planeHit = (rayObj, y) => { const pt = new THREE.Vector3(); return rayObj.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), pt) ? pt : null; };
  function findRoot(t) {
    const c = ctx.current; if (!c || !t) return null;
    if (t.kind === 'model') return c.groups.model.children[0] || null;
    for (const k of ['lx', 'sound', 'led', 'room', 'seating', 'util']) for (const o of c.groups[k].children) { const p = o.userData.pick; if (p && p.kind === t.kind && p.id === t.id) return o; }
    return null;
  }
  // lights riding on a truss move with it
  function rootsFor(list) {
    const P = latest.current;
    const trs = list.filter((m) => m.kind === 'truss').map((m) => P.project.lx.trusses.find((t) => t.id === m.id)).filter(Boolean);
    const inList = new Set(list.filter((m) => m.kind === 'fixture').map((m) => m.id));
    const riders = P.fixtures.filter((f) => f.placed && trs.some((t) => onTruss(f.placed, t)) && !inList.has(f.key)).map((f) => ({ kind: 'fixture', id: f.key }));
    return [...list, ...riders].map(findRoot).filter(Boolean).map((o) => ({ o, start: o.position.clone() }));
  }
  function posOf(t) {
    const P = latest.current, p = P.project;
    if (t.kind === 'fixture') { const f = P.fixtures.find((z) => z.key === t.id); return f && f.placed ? { x: f.placed.x, y: f.placed.y } : null; }
    if (t.kind === 'sitem') { const it = p.sound.items.find((z) => z.id === t.id); return it ? { x: it.x, y: it.y } : null; }
    if (t.kind === 'wall') { const w = p.led.walls.find((z) => z.id === t.id); return w ? { x: w.x, y: w.y } : null; }
    if (t.kind === 'screen') { const w = p.led.screens.find((z) => z.id === t.id); return w ? { x: w.x, y: w.y } : null; }
    if (t.kind === 'truss') { const w = p.lx.trusses.find((z) => z.id === t.id); return w ? { x: w.x, y: w.y } : null; }
    if (t.kind === 'item') { const it = p.items.find((z) => z.id === t.id); return it ? { x: it.x, y: it.y } : null; }
    if (t.kind === 'table') { const u = P.seating && P.seating.units.find((z) => z.id === t.id); return u ? { x: u.x, y: u.y } : null; }
    if (t.kind === 'uitem') { const u = (p.util.items || []).find((z) => z.id === t.id); return u ? { x: u.x, y: u.y } : null; }
    if (t.kind === 'aim') return { x: 0, y: 0 };
    if (t.kind === 'pstrip' || t.kind === 'ppoint') { const [sid, i] = String(t.id).split(':'); const st = ((p.pixel && p.pixel.strips) || []).find((z) => z.id === sid); const q = st && st.points[t.kind === 'ppoint' ? Number(i) : 0]; return q ? { x: q.x, y: q.y } : null; }
    return null;
  }
  // Hover (mouse): outline what is under the pointer and show its name and size
  function hoverAt(e) {
    const c = ctx.current;
    if (!c || e.pointerType !== 'mouse' || e.buttons || c.walk || c.tc.dragging) return;
    if (c.recording) return;
    c.hoverEv = { clientX: e.clientX, clientY: e.clientY };
    if (c.hoverRaf) return;
    c.hoverRaf = requestAnimationFrame(() => {
      c.hoverRaf = 0;
      const ev = c.hoverEv; if (!ev) return;
      const { t } = pick(ev);
      const key = t && t.kind !== 'aim' ? t.kind + ':' + t.id : '';
      if (key !== c.hoverKey) {
        c.hoverKey = key;
        if (c.hoverBox) { c.scene.remove(c.hoverBox); c.hoverBox.geometry.dispose(); c.hoverBox = null; }
        const root = key ? findRoot(t) : null;
        if (root) { c.hoverBox = new THREE.BoxHelper(root, '#8FB2F0'); c.scene.add(c.hoverBox); }
        c.dirty = true;
      }
      const r = wrap.current.getBoundingClientRect();
      setHover(key ? { x: ev.clientX - r.left, y: ev.clientY - r.top, text: labelOf(t) } : null);
    });
  }
  function clearHover() {
    const c = ctx.current; if (!c) return;
    c.hoverEv = null; c.hoverKey = '';
    if (c.hoverBox) { c.scene.remove(c.hoverBox); c.hoverBox.geometry.dispose(); c.hoverBox = null; c.dirty = true; }
    setHover(null);
  }
  // name and size of an item, for the hover tag
  function labelOf(t) {
    const P = latest.current, p = P.project;
    const n = numbersOf(p, t, P.numOpts) || {};
    const f2 = (x) => fmt(x);
    if (t.kind === 'fixture') { const f = P.fixtures.find((z) => z.key === t.id); return f ? `${f.name} · ${f.type || ''}`.trim() : 'Light'; }
    if (t.kind === 'truss') { const tr = p.lx.trusses.find((z) => z.id === t.id); return tr ? `${tr.name} · ${f2(tr.len)} m · trim ${f2(n.elev)} m` : 'Truss'; }
    if (t.kind === 'sitem') { const it = p.sound.items.find((z) => z.id === t.id); return it ? `${it.name || it.kind}${n.elev !== undefined ? ` · ${f2(n.elev)} m high` : ''}` : 'Sound'; }
    if (t.kind === 'wall') { const w = p.led.walls.find((z) => z.id === t.id); return w ? `${w.name} · ${f2(n.w)} × ${f2(n.tall)} m` : 'LED wall'; }
    if (t.kind === 'screen') { const sc = p.led.screens.find((z) => z.id === t.id); return sc ? `${sc.name} · ${sc.size}"` : 'Screen'; }
    if (t.kind === 'item') { const it = p.items.find((z) => z.id === t.id); return it ? `${itemType(it.type).label}${n.w !== undefined ? ` · ${f2(n.w)}${n.d !== undefined ? ` × ${f2(n.d)}` : ''} m` : ''}` : 'Item'; }
    if (t.kind === 'table') return `Table · ${f2(n.w)} m${n.seats !== undefined ? ` · ${n.seats} seats` : ''}`;
    if (t.kind === 'uitem') { const u = (p.util.items || []).find((z) => z.id === t.id); return u ? `${u.name}${u.amps ? ` · ${u.amps} A` : u.kg ? ` · ${u.kg} kg` : ''}` : 'Utility'; }
    if (t.kind === 'stage') return `Stage · ${f2(n.w)} × ${f2(n.d)} m · ${f2(n.elev)} m high`;
    return '';
  }
  function cancelDrag() {
    const c = ctx.current; if (!c || !c.drag) return;
    (c.drag.roots || []).forEach((r) => r.o.position.copy(r.start));
    c.drag = null; c.controls.enabled = !c.walk; c.dirty = true;
  }
  function clearLongPress() { const c = ctx.current; if (c && c.lp) { clearTimeout(c.lp.timer); c.lp = null; } }

  function onDown(e) {
    const c = ctx.current; if (!c) return;
    if (menuOpen) setMenuOpen(null);
    c.ptrs.add(e.pointerId);
    if (c.ptrs.size > 1) { clearLongPress(); cancelDrag(); c.down = null; return; } // two fingers = pan / zoom
    if (c.walk) { c.look = { x: e.clientX, y: e.clientY }; return; }
    if (e.button === 2) { c.rdown = { x: e.clientX, y: e.clientY }; return; }
    if (e.button !== 0) return;
    if (c.tc.dragging || c.tc.axis) return; // using the handles
    if (latest.current.placing3d) { c.placeDown = { x: e.clientX, y: e.clientY }; return; } // placing: a click puts it where you point
    const { hit, t, ray: r } = pick(e);
    if (!t) { c.down = { x: e.clientX, y: e.clientY, empty: true }; return; }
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
    // what to select / move: the item, its light group, or the whole selection it belongs to
    let list = null;
    if (t.kind !== 'aim') {
      const grp = !e.altKey && P.groupFor ? P.groupFor(t) : null;
      const inMulti = (P.multi || []).some((m) => same(m, t));
      if (grp && grp.members.length > 1) { list = grp.members; if (!(inMulti && P.multi.length === list.length)) P.onMulti(list); }
      else if (inMulti && P.multi.length > 1 && !e.altKey) list = P.multi;
      else P.onSelect(t);
    }
    c.down = { x: e.clientX, y: e.clientY, t };
    // phone / iPad: hold for the menu
    if (e.pointerType !== 'mouse' && t.kind !== 'aim' && P.onContext) {
      const cx = e.clientX, cy = e.clientY;
      c.lp = { x: cx, y: cy, timer: setTimeout(() => { c.lp = null; cancelDrag(); c.down = null; latest.current.onContext(t, cx, cy); }, 550) };
    }
    if (toolRef.current !== 'move' && t.kind !== 'aim') return; // other tools: a click selects, the handles do the change
    if (!list && !posOf(t)) return; // e.g. the stage: it stays against the wall
    // drag on the floor / stage the item stands on (not at the height you grabbed it): grabbing a head or a truss
    // from eye level made the plane almost flat to the view, so a tiny mouse move threw the item metres away
    const pos0 = posOf(t), pr = latest.current.project;
    let planeY = hit.point.y;
    if (pos0 && t.kind !== 'aim') {
      const base = floorAt(pr, settings3d(pr), pos0.x, pos0.y);
      const camY = c.camera.position.y;
      if (Math.abs(camY - planeY) < 2.5 || planeY > camY - 0.3) planeY = Math.min(planeY, base);
    }
    const p0 = planeHit(r, planeY);
    if (!p0) return;
    c.drag = { t, list: list || [t], group: !!list, planeY, p0, o: pos0, moved: false, last: null, roots: null };
    c.controls.enabled = false;
  }
  function onMoveEv(e) {
    const c = ctx.current; if (!c) return;
    if (c.lp && Math.hypot(e.clientX - c.lp.x, e.clientY - c.lp.y) > 8) clearLongPress();
    if (c.walk && c.look) {
      const dx = e.clientX - c.look.x, dy = e.clientY - c.look.y; c.look = { x: e.clientX, y: e.clientY };
      const eul = new THREE.Euler().setFromQuaternion(c.camera.quaternion, 'YXZ');
      eul.y -= dx * 0.004; eul.x = Math.max(-1.3, Math.min(1.3, eul.x - dy * 0.004));
      c.camera.quaternion.setFromEuler(eul); c.dirty = true;
      return;
    }
    const d = c.drag;
    if (!d) { hoverAt(e); return; }
    if (hover) setHover(null);
    if (!d.moved && c.down && Math.hypot(e.clientX - c.down.x, e.clientY - c.down.y) < 4) return;
    const rr = setRay(e);
    if (d.t.kind === 'aim') { const q = roomHit(rr); if (!q) return; d.moved = true; latest.current.onMove(d.t, snap(q.x), snap(q.y), q.z); return; } // anywhere in the room: floor, stage, walls or ceiling
    if (Math.abs(rr.direction.y) < 0.06) return; // looking along the floor: no sensible point, keep it where it is
    const p = planeHit(rr, d.planeY);
    if (!p) return;
    if (d.last && Math.hypot(p.x - d.p0.x - d.last.dx, p.z - d.p0.z - d.last.dz) > 6) return; // ignore a wild jump
    const dx = snap(p.x - d.p0.x), dz = snap(p.z - d.p0.z);
    if (!d.roots || !d.roots.length) d.roots = rootsFor(d.list); // found once the item is ready (e.g. a table just picked)
    // move just these items on screen; the layout is updated once, when you let go
    d.roots.forEach((r) => { r.o.position.x = r.start.x + dx; r.o.position.z = r.start.z + dz; });
    d.moved = true; d.last = { dx, dz };
    setLive(d.group ? `Moving ${d.list.length} items · ${fmt(dx)}, ${fmt(dz)} m` : d.o ? `X ${fmt(d.o.x + dx)} · Y ${fmt(d.o.y + dz)} m` : '');
    c.groups.sel.children.forEach((h) => h.update && h.update());
    c.dirty = true;
  }
  function onUp(e) {
    const c = ctx.current; if (!c) return;
    c.ptrs.delete(e.pointerId);
    clearLongPress();
    // right-click without dragging: menu for the item under the pointer
    if (e.button === 2 && c.rdown) {
      const moved = Math.hypot(e.clientX - c.rdown.x, e.clientY - c.rdown.y) > 5;
      c.rdown = null;
      if (!moved && !c.walk) { const { t } = pick(e); if (t && latest.current.onContext) latest.current.onContext(t, e.clientX, e.clientY); }
      return;
    }
    c.look = null;
    const P = latest.current;
    if (c.placeDown) {
      const pd = c.placeDown; c.placeDown = null;
      if (Math.hypot(e.clientX - pd.x, e.clientY - pd.y) < 5 && P.placing3d && P.onPlace3d) {
        if (P.placing3d.type === 'aim') { const q = roomHit(setRay(e)); if (q) P.onPlace3d(q.x, q.y, q.z); return; } // aiming: floor, stage, walls or ceiling
        const pt = surfaceHit(e); // LED tape sticks to whatever you click; other things land where you point (on the stage too)
        if (pt) P.onPlace3d(pt.x, pt.z, Math.max(0, pt.y));
      }
      return;
    }
    if (c.drag) {
      const d = c.drag; c.drag = null; c.controls.enabled = !c.walk; setLive('');
      if (d.moved && d.last) {
        if (d.t.kind === 'aim') P.onCommit(d.t);
        else if (d.group) { P.onGroupStart(d.list); P.onGroupMove(d.last.dx, d.last.dz); P.onGroupEnd(); }
        else if (d.o) { P.onMove(d.t, snap(d.o.x + d.last.dx), snap(d.o.y + d.last.dz)); P.onCommit(d.t); }
        if (d.roots) resetLater(d.roots);
      }
    } else if (c.down && c.down.empty && Math.hypot(e.clientX - c.down.x, e.clientY - c.down.y) < 4) {
      P.onSelect(null);
      if (P.onMulti) P.onMulti([]);
    }
    c.down = null;
  }
  function onDbl(e) {
    const c = ctx.current; if (!c || c.walk || c.tc.dragging) return;
    const { hit, t, any } = pick(e);
    const root = t ? findRoot(t) : null;
    const target = root ? new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3()) : hit ? hit.point : any ? any.point : null;
    if (!target) return;
    const dirV = new THREE.Vector3().subVectors(c.camera.position, c.controls.target).normalize();
    c.fly = { t0: performance.now(), p0: c.camera.position.clone(), p1: target.clone().addScaledVector(dirV, hit ? 3.5 : 8), t0v: c.controls.target.clone(), t1: target.clone() };
  }
  const pad = (k, on) => { const c = ctx.current; if (c) c.keys[k] = on; };

  // what the chosen tool can do with what is selected
  const toolHint = (() => {
    if (walk) return '';
    if (multi.length > 1) return `${multi.length} selected: drag one to move them all. Pick one item to rotate, raise or resize it.`;
    if (!single) return 'Click an item to edit it.';
    if (modelMove) return toolOk(tool, nums) ? '' : 'The model keeps its real size. Change its units in Venue instead.';
    if (toolOk(tool, nums)) {
      return { move: 'Drag the item to move it. Arrow keys nudge 0.1 m (Shift = 1 m).', rotate: `Drag the ring to turn it (${nums.rotStep}° steps).`, height: 'Drag the green arrow up or down.', scale: nums.panels ? 'Drag a handle: the wall grows by whole panels.' : 'Drag a handle to resize.' }[tool];
    }
    if (tool === 'move' && single.kind === 'stage') return 'The stage stays against the upstage wall. Use Scale or Height.';
    if (tool === 'height') return nums && nums.hang !== undefined ? 'Lights hang under their truss: select the truss and use Height.' : (nums && nums.elevNote) || "This item's height is fixed.";
    if (tool === 'rotate') return "This item doesn't turn.";
    if (tool === 'scale') return 'This item has a fixed size.';
    return '';
  })();
  const toolWarn = walk || !single || multi.length > 1 || toolOk(tool, nums) ? '' : toolHint; // only say what can't be done

  return (
    <div className="view3d" style={{ display: active ? 'block' : 'none' }}>
      <div ref={wrap} className="view3d-canvas" onPointerDown={onDown} onPointerMove={onMoveEv} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={(e) => { onUp(e); clearHover(); }} onDoubleClick={onDbl} onContextMenu={(e) => e.preventDefault()} onDragOver={onDragOverLib} onDrop={onDropLib} />
      <div className="v3-overlay">
        <div className="v3-top">
          <div className="v3-cams">
            <div className="v3-drop">
              <button className="btn small" aria-haspopup="menu" aria-expanded={menuOpen === 'view'} onClick={() => setMenuOpen(menuOpen === 'view' ? null : 'view')}>View ▾</button>
              {menuOpen === 'view' && (
                <div className="v3-menu" role="menu" onClick={() => setMenuOpen(null)}>
                  <button role="menuitem" onClick={() => fitView(false)}>Whole room<span>0</span></button>
                  {[['bird', "Bird's-eye (O)"], ['show', 'Show view'], ['foh', 'From FOH'], ['stage', 'From the stage'], ['guest', 'Guest seat'], ['top', 'Top down']].map(([id, label]) => <button key={id} role="menuitem" onClick={() => preset(id)}>{label}</button>)}
                </div>
              )}
            </div>
            <button className={'btn small' + (walk ? ' primary' : '')} onClick={() => setWalkMode(!walk)}>{walk ? 'Stop walking' : '🚶 Walk'}</button>
            {!walk && single && <button className={'btn small' + (focused ? ' primary' : '')} onClick={() => (focused ? unfocus() : focusOn(single))} title="Lock the camera on the selected item (F)">{focused ? `◉ ${focused}` : '◎ Focus'}</button>}
            {!walk && !single && focused && <button className="btn small primary" onClick={unfocus}>◉ {focused}</button>}
          </div>
          <div className="v3-quality">
            {fpsOn && <span className="v3-fps" aria-label="Frames per second">{fps ? `${fps} fps` : 'idle'}</span>}
            <div className="v3-drop">
              <button className="btn small icon" aria-label="3D settings" aria-expanded={menuOpen === 'gear'} onClick={() => setMenuOpen(menuOpen === 'gear' ? null : 'gear')}>⚙</button>
              {menuOpen === 'gear' && (
                <div className="v3-menu v3-menu-r" role="menu">
                  <div className="v3-menu-row"><span>Quality</span>
                    <div className="seg" role="group" aria-label="3D quality">
                      <button className={quality === 'smooth' ? 'on' : ''} onClick={() => setQuality('smooth')} title="Faster: lower resolution, simpler beams">Smooth</button>
                      <button className={quality === 'best' ? 'on' : ''} onClick={() => setQuality('best')} title="Sharpest picture">Best</button>
                    </div>
                  </div>
                  <label className="check small"><input type="checkbox" checked={fpsOn} onChange={(e) => setFpsOn(e.target.checked)} /> Show FPS</label>
                  <label className="check small"><input type="checkbox" checked={appSet.grid.show} onChange={(e) => setSettings({ grid: { show: e.target.checked } })} /> Floor grid</label>
                </div>
              )}
            </div>
            <button className="btn small icon" aria-label="Help and keyboard shortcuts" title="Help (?)" onClick={() => props.onHelp && props.onHelp()}>?</button>
          </div>
        </div>
        {!walk && (
          <div className="v3-toolbox">
            <div className="v3-tools" role="toolbar" aria-label="3D tools">
              {TOOLS.map(([id, label, key]) => (
                <button key={id} className={tool === id ? 'on' : ''} aria-pressed={tool === id} title={`${label} (${key})`} onClick={() => setTool(id)}>
                  <ToolIcon id={id} /><span>{label}</span><kbd>{(currentKeys()['tool' + id[0].toUpperCase() + id.slice(1)] || [key])[0]}</kbd>
                </button>
              ))}
            </div>
            {(live || toolWarn) && <div className={'v3-live' + (live ? ' on' : '')} role="status">{live || toolWarn}</div>}
          </div>
        )}
      </div>
      {walk && (
        <div className="v3-pad" aria-label="Walk controls">
          {[['padF', '▲', 'Forward'], ['padL', '◀', 'Left'], ['padB', '▼', 'Back'], ['padR', '▶', 'Right']].map(([k, ch, label]) => (
            <button key={k} className={'v3-' + k} aria-label={label} onPointerDown={(e) => { e.stopPropagation(); pad(k, true); }} onPointerUp={() => pad(k, false)} onPointerLeave={() => pad(k, false)}>{ch}</button>
          ))}
        </div>
      )}
      {hint && <div className="v3-help">{hint}</div>}
      {hover && !live && <div className="v3-tag" style={{ left: hover.x + 14, top: hover.y + 16 }}>{hover.text}</div>}
    </div>
  );
}
