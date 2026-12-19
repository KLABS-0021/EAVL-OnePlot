// Builds the 3D model of the venue from the 2D layout (metres: plan x → 3D x, plan y → 3D z, height → 3D y).
// Everything is simple low-poly shapes at real sizes, in a clean "SketchUp" style.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { roomPolygon, stageRect, stageParts, inStagePart } from '../model/project.js';
import { itemBox, inItem } from '../model/items.js';
import { TYPE_COLOR } from '../model/lx.js';
import { wallSpec, tvWidth, tvHeight } from '../model/led.js';
import { getSettings } from '../store/settings.js';
import { ledTestCanvas } from '../model/ledPattern.js';
import { videoPlayer } from '../store/media.js';
import { beamOf, beamShapes, beamEnd, hangHeight, isLit, moveAim, emptyShow, movePlan, GOBO_SHAPES } from '../model/showlight.js';
import { wallElev } from '../model/transform.js';
import { itemType, itemHeight, itemOpt } from '../model/items.js';
import { propModel, personGeo, soundDesk, standTable } from './props.js';
import { utilType, cableColor } from '../model/util.js';

export const DEFAULT_3D = {
  wallH: 6, ceiling: true, stageH: 1.0,
  wallColor: '#EEEBE4', floorColor: '#7A3B46', stageColor: '#2A2C31', drapeColor: '#16171A',
  people: true, haze: 0.5, edges: true, labels: true,
};
export const settings3d = (p) => ({ ...DEFAULT_3D, ...((p && p.view3d) || {}) });

// Lambert materials: soft, clean shading that is much lighter to draw than realistic (PBR) materials.
const mats = new Map();
const OK = ['side', 'transparent', 'opacity', 'emissive', 'emissiveIntensity', 'wireframe'];
function mat(color, opts = {}) {
  const o = Object.fromEntries(Object.entries(opts).filter(([k]) => OK.includes(k)));
  const k = color + JSON.stringify(o);
  if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color, ...o }));
  return mats.get(k);
}
// shared shapes: the same box / cylinder size is made only once
const geos = new Map();
const geo = (key, make) => { if (!geos.has(key)) { const g = make(); g.userData.shared = true; geos.set(key, g); } return geos.get(key); };
const box = (w, h, d, color, opts) => new THREE.Mesh(geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), mat(color, opts));
const cyl = (rt, rb, h, color, seg = 16, opts) => new THREE.Mesh(geo(`c${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), mat(color, opts));

// Merge all parts of one object that share a material into a single mesh (far fewer things to draw).
export function compact(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const byMat = new Map();
  const pick = root.userData.pick;
  root.traverse((o) => {
    if (o === root || !o.isMesh || o.isInstancedMesh) return;
    const g = o.geometry.index ? o.geometry.clone() : o.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    ['uv1', 'uv2', 'color'].forEach((a) => g.deleteAttribute && g.getAttribute(a) && g.deleteAttribute(a));
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(g.index ? g : g);
  });
  const lines = [];
  root.traverse((o) => {
    if (o === root || !(o.isLine || o.isLineSegments)) return;
    const rel = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const l = new THREE.LineSegments(o.geometry.clone().applyMatrix4(rel), o.material);
    if (pick) l.userData.pick = pick;
    lines.push(l);
  });
  root.clear();
  byMat.forEach((list, m) => {
    const indexed = list.every((g) => g.index), plain = list.map((g) => (indexed ? g : g.index ? g.toNonIndexed() : g));
    const merged = mergeGeometries(plain, false) || plain[0];
    const mesh = new THREE.Mesh(merged, m);
    if (pick) mesh.userData.pick = pick;
    root.add(mesh);
    plain.forEach((g) => { if (g !== merged) g.dispose(); });
  });
  lines.forEach((l) => root.add(l));
  return root;
}
function tag(obj, kind, id) { obj.userData.pick = { kind, id }; obj.traverse((c) => { c.userData.pick = { kind, id }; }); return obj; }
function edges(mesh, color = '#3C4352') {
  const lm = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.55 }); lm.userData.own = true;
  const l = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 30), lm);
  mesh.add(l);
  return mesh;
}
function disposeGroup(g) {
  g.traverse((o) => {
    if (o.isInstancedMesh) o.dispose(); // frees the per-instance GPU buffers (people, chairs, downlights)
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    if (o.material && o.material.userData && o.material.userData.own) o.material.dispose();
  });
  g.clear();
}

// Floor height at a point: the stage, a deck item (riser, round stage, runway, steps), or the room floor.
export function floorAt(project, s, x, y, skip) {
  let h = 0;
  if (stageParts(project.venue).some((p) => inStagePart(p, x, y))) h = s.stageH;
  for (const it of project.items) {
    if (it === skip || !isSurface(it)) continue;
    if (inItem(it, x, y)) h = Math.max(h, it.type === 'steps' ? itemHeight(it, s.stageH) : itemBase(project, s, it) + itemHeight(it, s.stageH));
  }
  return h;
}
/** Is there a table / counter / case under this item's centre (so desks don't get their own table)? */
function onSurface(project, it) {
  return project.items.some((o) => o !== it && itemType(o.type).top && (o.w || 0) * (o.h || 0) > (it.w || 0) * (it.h || 0) && inItem(o, it.x, it.y));
}
/**
 * Floor height for walking: on stage steps it rises one step at a time along the run (climbing towards
 * the stage), everywhere else it is the normal floor / stage / deck height.
 */
export function walkFloorAt(project, s, x, y) {
  for (const it of project.items) {
    if (it.type !== 'steps' || !inItem(it, x, y)) continue;
    const top = itemHeight(it, s.stageH), run = it.h || 0.9;
    const a = (-(Number(it.rot) || 0) * Math.PI) / 180, dx = x - it.x, dy = y - it.y;
    const ly = dx * Math.sin(a) + dy * Math.cos(a); // + = bottom of the steps, - = top (the stage)
    const f = Math.max(0, Math.min(1, (run / 2 - ly) / run));
    const n = Math.max(1, Math.round(top / 0.2)); // 20 cm risers, like the steps are drawn
    return (Math.min(n, Math.floor(f * (n + 1))) / n) * top;
  }
  return floorAt(project, s, x, y);
}
const isSurface = (it) => { const T = itemType(it.type); return !!(T.deck || T.top); };
const areaOf = (it) => (it.w || 0) * (it.h || 0);
/** Where an item stands: on the stage, or on top of a bigger deck / table under its centre. Never under them. */
export function itemBase(project, s, it) {
  const T = itemType(it.type);
  if (it.type === 'steps' || it.stageDrape || T.group === 'building' || it.type === 'scaffold') return 0;
  let h = stageParts(project.venue).some((p) => inStagePart(p, it.x, it.y)) ? s.stageH : 0;
  for (const o of project.items) {
    if (o === it || o.type === 'steps' || !isSurface(o) || areaOf(o) <= areaOf(it)) continue; // only bigger things carry it
    if (inItem(o, it.x, it.y)) h = Math.max(h, itemBase(project, s, o) + itemHeight(o, s.stageH));
  }
  return h;
}

// Floor patterns, drawn once per colour: the texture covers `size` metres and repeats.
const floorTex = new Map();
function floorTexture(kind, color) {
  const key = kind + color;
  if (floorTex.has(key)) return floorTex.get(key);
  const size = { hotel: 1.6, diamond: 0.8, wood: 1.8, marble: 1.2, tile: 0.6 }[kind] || 1;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), base = new THREE.Color(color);
  const shade = (k) => { const x = base.clone().multiplyScalar(k); return `#${x.getHexString()}`; };
  const tint = (k) => { const x = base.clone().lerp(new THREE.Color('#D9B76A'), k); return `#${x.getHexString()}`; };
  g.fillStyle = color; g.fillRect(0, 0, 256, 256);
  if (kind === 'hotel') { // swirls and medallions, like ballroom carpet
    g.strokeStyle = tint(0.45); g.lineWidth = 6;
    for (const [cx, cy] of [[0, 0], [256, 0], [0, 256], [256, 256], [128, 128]]) { g.beginPath(); g.arc(cx, cy, 52, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(cx, cy, 22, 0, Math.PI * 2); g.fillStyle = tint(0.3); g.fill(); }
    g.strokeStyle = shade(0.7); g.lineWidth = 4;
    for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(64 * i, 128); g.bezierCurveTo(64 * i + 20, 70, 64 * i + 44, 186, 64 * i + 64, 128); g.stroke(); }
  } else if (kind === 'diamond') {
    g.strokeStyle = shade(0.65); g.lineWidth = 5; g.beginPath(); g.moveTo(128, 0); g.lineTo(256, 128); g.lineTo(128, 256); g.lineTo(0, 128); g.closePath(); g.stroke();
    g.fillStyle = tint(0.35); g.beginPath(); g.arc(128, 128, 10, 0, Math.PI * 2); g.fill();
  } else if (kind === 'wood') {
    for (let i = 0; i < 8; i++) { g.fillStyle = shade(0.85 + ((i * 37) % 30) / 100); g.fillRect(0, i * 32, 256, 31); g.fillStyle = shade(0.6); g.fillRect(((i * 97) % 256), i * 32, 2, 31); }
  } else if (kind === 'marble') {
    g.strokeStyle = 'rgba(120,120,120,0.35)'; g.lineWidth = 1.5;
    for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(0, i * 30 + 5); g.bezierCurveTo(80, i * 30 + 40, 170, i * 30 - 30, 256, i * 30 + 12); g.stroke(); }
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.strokeRect(0, 0, 256, 256);
  } else if (kind === 'tile') { g.strokeStyle = shade(0.6); g.lineWidth = 4; g.strokeRect(0, 0, 256, 256); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / size, 1 / size); t.anisotropy = 8;
  floorTex.set(key, t);
  return t;
}

// House lights: a grid of ceiling downlights. Level 100 / 70 / 50 / 30 / 0 (s.house).
// The warm pools on the floor only show in SHOW LIGHT (the dark room); View3D turns them on / off.
let blobTex = null;
function blobTexture() {
  if (blobTex) return blobTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.5)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  blobTex = new THREE.CanvasTexture(c);
  return blobTex;
}
let poolTex = null;
function poolTexture() {
  if (poolTex) return poolTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,222,180,0.85)'); gr.addColorStop(0.35, 'rgba(255,214,168,0.6)'); gr.addColorStop(0.7, 'rgba(255,205,155,0.22)'); gr.addColorStop(1, 'rgba(255,200,150,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  poolTex = new THREE.CanvasTexture(c); poolTex.colorSpace = THREE.SRGBColorSpace;
  return poolTex;
}
/** House lights in their own group, so changing the level or count does not rebuild the whole room. */
export function buildHouse(g, project, s) {
  disposeGroup(g);
  addHouseLights(g, roomPolygon(project.venue), s);
}
export const houseLevel = (s) => (s.house === undefined || s.house === null ? 100 : Number(s.house));
function addHouseLights(g, poly, s) {
  const lvl = houseLevel(s) / 100;
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  const inside = (x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  // N downlights spread evenly in a grid that follows the room's shape (s.downlights, default 24)
  const N = Math.max(0, Math.round(Number(s.downlights ?? 24)));
  if (!N) return;
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), RW = x1 - x0, RL = y1 - y0;
  const pts = [];
  for (let extra = 0; extra < 6 && pts.length < N; extra++) { // grow the grid until N fit inside the room
    pts.length = 0;
    const n = N + extra * Math.ceil(N * 0.15);
    const cols = Math.max(1, Math.round(Math.sqrt((n * RW) / RL))), rows = Math.max(1, Math.ceil(n / cols));
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x = x0 + (RW * (c + 0.5)) / cols, y = y0 + (RL * (r + 0.5)) / rows; if (inside(x, y)) pts.push([x, y]); }
  }
  pts.splice(N);
  if (!pts.length) return;
  // a downlight with a 60° beam: the pool on the floor is wallH × tan(30°) across each way, so the pools overlap into one even wash
  const poolD = Math.max(2, 2 * s.wallH * Math.tan(Math.PI / 6));
  const m4 = new THREE.Matrix4();
  const disc = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 16), new THREE.MeshBasicMaterial({ toneMapped: false, color: new THREE.Color('#FFE6C4').multiplyScalar(0.25 + 0.75 * lvl) }), pts.length);
  pts.forEach(([x, y], i) => { m4.makeTranslation(x, s.wallH - 0.015, y); disc.setMatrixAt(i, m4); });
  disc.material.userData.own = true; disc.geometry.userData.own = true;
  g.add(disc);
  if (lvl > 0) {
    const spacing = Math.sqrt((RW * RL) / pts.length), over = Math.max(1, poolD / spacing); // fewer lights → each pool a bit brighter, more → softer
    const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(poolD, poolD), new THREE.MeshBasicMaterial({ toneMapped: false, map: poolTexture(), transparent: true, opacity: Math.min(0.75, (0.9 * lvl) / over), depthWrite: false, blending: THREE.AdditiveBlending }), pts.length);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), one = new THREE.Vector3(1, 1, 1);
    pts.forEach(([x, y], i) => { m4.compose(new THREE.Vector3(x, 0.03, y), q, one); pool.setMatrixAt(i, m4); });
    pool.material.userData.own = true;
    pool.userData.housePools = true; pool.visible = false;
    pool.renderOrder = 2;
    g.add(pool);
  }
}

// ---------- Room, stage, building items ----------
export function buildRoom(g, project, s) {
  disposeGroup(g);
  const v = project.venue;
  const poly = roomPolygon(v);
  // floor (carpet)
  const shape = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, y)));
  const ftex = s.floorPattern && s.floorPattern !== 'plain' ? floorTexture(s.floorPattern, s.floorColor) : null;
  const fmat = ftex ? new THREE.MeshLambertMaterial({ map: ftex, side: THREE.DoubleSide }) : mat(s.floorColor, { side: THREE.DoubleSide });
  if (ftex) fmat.userData.own = true;
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(shape), fmat);
  floor.rotation.x = Math.PI / 2; floor.position.y = 0;
  floor.userData.floor = true;
  g.add(floor);
  // walls: one-sided panels facing inward, so you can always see inside from outside (like a model)
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
    const len = Math.hypot(x2 - x1, y2 - y1);
    // doors on this wall cut a real opening (open the door and you look outside)
    const ux = (x2 - x1) / (len || 1), uy = (y2 - y1) / (len || 1);
    const gaps = project.items.filter((it) => it.type === 'door').map((it) => {
      const t = (it.x - x1) * ux + (it.y - y1) * uy, d = Math.abs((it.x - x1) * uy - (it.y - y1) * ux);
      const w = Math.max(0.7, it.w || 1.8);
      return d <= 0.6 && t > -w / 2 && t < len + w / 2 ? [Math.max(0.02, t - w / 2), Math.min(len - 0.02, t + w / 2), Math.min(s.wallH - 0.1, itemHeight(it, s.stageH) || 2.2)] : null;
    }).filter(Boolean).sort((p1, p2) => p1[0] - p2[0]);
    let wallGeo;
    if (gaps.length) {
      const H2 = s.wallH / 2, L2 = len / 2, sh = new THREE.Shape();
      sh.moveTo(-L2, -H2);
      let cur = 0;
      gaps.forEach(([a, b, dh]) => { if (a < cur) return; sh.lineTo(a - L2, -H2); sh.lineTo(a - L2, dh - H2); sh.lineTo(b - L2, dh - H2); sh.lineTo(b - L2, -H2); cur = b; });
      sh.lineTo(L2, -H2); sh.lineTo(L2, H2); sh.lineTo(-L2, H2); sh.lineTo(-L2, -H2);
      wallGeo = new THREE.ShapeGeometry(sh);
    } else wallGeo = new THREE.PlaneGeometry(len, s.wallH);
    const wall = new THREE.Mesh(wallGeo, mat(s.wallColor, { side: THREE.FrontSide }));
    wall.position.set((x1 + x2) / 2, s.wallH / 2, (y1 + y2) / 2);
    wall.rotation.y = -Math.atan2(y2 - y1, x2 - x1); // front side faces into the room
    if (s.edges) edges(wall, '#B8BDC6');
    g.add(wall);
    // skirting line (broken at the doors)
    const pieces = []; let from = 0;
    gaps.forEach(([a, b]) => { if (a > from) pieces.push([from, a]); from = Math.max(from, b); });
    if (from < len) pieces.push([from, len]);
    pieces.forEach(([a, b]) => {
      const sk = new THREE.Mesh(new THREE.PlaneGeometry(b - a, 0.12), mat('#5B6170'));
      sk.position.copy(wall.position); sk.position.y = 0.06; sk.rotation.copy(wall.rotation); sk.translateX((a + b) / 2 - len / 2); sk.translateZ(0.005);
      g.add(sk);
    });
  }
  if (s.ceiling) {
    const ceil = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat('#F7F6F3'));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = s.wallH; // faces down: seen from inside, invisible from above
    g.add(ceil);
  }
  // main stage (rectangle, T with runway, or round) with black skirt, drape behind
  const st = stageRect(v);
  // the whole stage turns around its centre (any angle), so it is built in one group placed at the centre
  const stg = new THREE.Group();
  if (st) { stg.position.set(st.cx, 0, st.cy); stg.rotation.y = -((st.rot || 0) * Math.PI) / 180; }
  stageParts(v).forEach((p) => {
    let deck;
    const ox = st ? st.cx : 0, oz = st ? st.cy : 0;
    if (p.type === 'circle') { deck = edges(cyl(p.r, p.r, s.stageH, s.stageColor, 40), '#55595F'); deck.position.set(p.cx - ox, s.stageH / 2, p.cy - oz); }
    else {
      deck = edges(box(p.w, s.stageH, p.h, s.stageColor), '#55595F');
      deck.position.set(p.x + p.w / 2 - ox, s.stageH / 2, p.y + p.h / 2 - oz);
      const skirt = new THREE.Mesh(new THREE.PlaneGeometry(p.w, s.stageH), mat('#0F1012'));
      skirt.position.set(p.x + p.w / 2 - ox, s.stageH / 2, p.y + p.h + 0.01 - oz);
      stg.add(skirt);
    }
    stg.add(deck);
  });
  if (st) g.add(tag(stg, 'stage', 'stage'));
  // the stage drape is a normal item now (Venue → item 'Stage drape'), drawn below
  // items (building, stage area, front of house, food & drinks, tables, backstage)
  const blobs = []; // soft contact shadows under things standing on the floor or stage
  for (const it of project.items) {
    const b = itemBox(it), T = itemType(it.type);
    const rot = -((it.rot || 0) * Math.PI) / 180;
    const hgt = itemHeight(it, s.stageH);
    let o = null;
    const pr = propModel(it, T, { hgt, wallH: s.wallH, onSurface: onSurface(project, it) }, itemOpt);
    if (pr) {
      let inner = pr;
      const tilt = T.tilt ? Number(it.tilt) || 0 : 0;
      if (tilt) { // tip it over around its middle, then stand it back on the floor
        const tg = new THREE.Group(); pr.position.y = -hgt / 2; tg.add(pr); tg.rotation.x = (tilt * Math.PI) / 180;
        const w = new THREE.Group(); w.add(tg); w.updateMatrixWorld(true);
        tg.position.y = -new THREE.Box3().setFromObject(tg).min.y; inner = w;
      }
      o = new THREE.Group(); o.add(inner); o.position.set(it.x, 0, it.y); o.rotation.y = rot;
      o = compact(o); o.userData.turned = true;
    } else switch (it.type) {
      case 'pillar': o = edges(box(it.w, s.wallH, it.h, '#D8D4CC')); o.position.set(it.x, s.wallH / 2, it.y); break;
      case 'door': { o = box(Math.max(it.w, 0.6), hgt || 2.2, 0.08, '#6B4F3A'); o.position.set(it.x, (hgt || 2.2) / 2, it.y); o.rotation.y = rot; break; }
      case 'power13': case 'power3p': o = box(0.3, 0.3, 0.15, it.type === 'power3p' ? '#C4320A' : '#F2F2F2'); o.position.set(it.x, 0.4, it.y); break;
      case 'smoke': o = cyl(0.12, 0.12, 0.05, '#FFFFFF'); o.position.set(it.x, s.wallH - 0.03, it.y); break;
      case 'label': break;
      case 'steps': {
        // stairs going up toward the item's "front" (rotation 0 = climbing toward the top wall)
        o = new THREE.Group();
        const n = Math.max(2, Math.round(hgt / 0.2)), run = it.h / n;
        for (let i = 0; i < n; i++) { const hh = (hgt * (i + 1)) / n; const stp = box(it.w, hh, run, '#3A3D44'); stp.position.set(0, hh / 2, it.h / 2 - run * (i + 0.5)); o.add(stp); }
        o.position.set(it.x, 0, it.y); o.rotation.y = rot;
        o = compact(o);
        break;
      }
      case 'drape': { // black drape with folds, any width / height, turned in 90° steps
        const H = Math.max(0.5, hgt || 3), len = it.w;
        o = new THREE.Group();
        // real pleats: the cloth waves in and out, so stage light shows the folds
        const cg = new THREE.PlaneGeometry(len, H, Math.min(600, Math.ceil(len * 18)), 1);
        const cp = cg.attributes.position; for (let i = 0; i < cp.count; i++) cp.setZ(i, Math.sin(cp.getX(i) * 7.5) * 0.06);
        cg.computeVertexNormals();
        const cloth = new THREE.Mesh(cg, mat(s.drapeColor, { side: THREE.DoubleSide })); cloth.position.y = H / 2; o.add(cloth);
        const pipe = cyl(0.025, 0.025, len, '#9AA1AB', 8); pipe.rotation.z = Math.PI / 2; pipe.position.y = H; o.add(pipe);
        o.position.set(it.x, 0, it.y);
        o = compact(o);
        break;
      }
      default: {
        if (T.shape === 'room') { // a room of its own (green room, dressing room, foyer…): floor and real walls, a doorway facing the main room
          o = new THREE.Group();
          const fl = new THREE.Mesh(new THREE.PlaneGeometry(it.w, it.h), mat(T.c3d || '#5E4A3A')); fl.rotation.x = -Math.PI / 2; fl.position.y = 0.005; o.add(fl);
          const wh = Math.min(s.wallH, it.type === 'foyerout' ? Math.max(3, s.wallH * 0.7) : 2.8), th = 0.1, gap = Math.min(1.6, it.w * 0.5, it.h * 0.5);
          // which side faces the middle of the main room (in the item's own turned frame)
          const cx = (Number(project.venue.width) || 20) / 2 - it.x, cy = (Number(project.venue.length) || 20) / 2 - it.y, ra = ((Number(it.rot) || 0) * Math.PI) / 180;
          const lx0 = cx * Math.cos(ra) + cy * Math.sin(ra), ly0 = -cx * Math.sin(ra) + cy * Math.cos(ra);
          const doorSide = Math.abs(lx0) / it.w > Math.abs(ly0) / it.h ? (lx0 > 0 ? 'E' : 'W') : ly0 > 0 ? 'S' : 'N';
          const wm = mat(it.type === 'foyerout' ? s.wallColor : '#E7E3DC');
          // doors on this room's walls make the openings (else one doorway facing the main room);
          // a side that lies along the main room's wall is left out: the main wall (with its door gaps) is the wall
          const poly = roomPolygon(project.venue), ca = Math.cos(ra), sa = Math.sin(ra);
          const world = (u, v) => [it.x + u * ca - v * sa, it.y + u * sa + v * ca];
          const onMainWall = (u0, v0, u1, v1) => {
            const [ax, ay] = world(u0, v0), [bx, by] = world(u1, v1), mx = (ax + bx) / 2, my = (ay + by) / 2;
            for (let i = 0; i < poly.length; i++) {
              const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length], L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L;
              const t = (mx - x1) * ux + (my - y1) * uy, d = Math.abs((mx - x1) * uy - (my - y1) * ux);
              const par = Math.abs(((bx - ax) * uy - (by - ay) * ux) / (Math.hypot(bx - ax, by - ay) || 1)) < 0.05;
              if (d < 0.45 && par && t > 0 && t < L) return true;
            }
            return false;
          };
          const doorsHere = project.items.filter((d) => d.type === 'door').map((d) => { const dx = d.x - it.x, dy = d.y - it.y; return { u: dx * ca + dy * sa, v: -dx * sa + dy * ca, w: Math.max(0.7, d.w || 1.8) }; });
          const anyDoor = doorsHere.some((d) => (Math.abs(Math.abs(d.v) - it.h / 2) < 0.6 && Math.abs(d.u) < it.w / 2) || (Math.abs(Math.abs(d.u) - it.w / 2) < 0.6 && Math.abs(d.v) < it.h / 2));
          const side = (name, x, z, len, along) => {
            const ends = { N: [-it.w / 2, -it.h / 2, it.w / 2, -it.h / 2], S: [-it.w / 2, it.h / 2, it.w / 2, it.h / 2], W: [-it.w / 2, -it.h / 2, -it.w / 2, it.h / 2], E: [it.w / 2, -it.h / 2, it.w / 2, it.h / 2] }[name];
            if (onMainWall(...ends)) return; // shared with the ballroom wall
            const mine = doorsHere.filter((d) => (along === 'x' ? Math.abs(d.v - z) < 0.6 && Math.abs(d.u) < it.w / 2 : Math.abs(d.u - x) < 0.6 && Math.abs(d.v) < it.h / 2)).map((d) => { const c0 = along === 'x' ? d.u - x : d.v - z; return [c0 - d.w / 2, c0 + d.w / 2]; }).sort((a, b) => a[0] - b[0]);
            const holes = mine.length ? mine : !anyDoor && name === doorSide ? [[-gap / 2, gap / 2]] : [];
            const parts = []; let from = -len / 2;
            holes.forEach(([a, b]) => { if (a > from) parts.push([from, Math.max(from, a)]); from = Math.max(from, b); });
            if (from < len / 2) parts.push([from, len / 2]);
            holes.forEach(([a, b]) => { const g2 = b - a, mid = (a + b) / 2; if (wh > 2.3 && g2 > 0) { const lin = new THREE.Mesh(along === 'x' ? new THREE.BoxGeometry(g2, wh - 2.2, th) : new THREE.BoxGeometry(th, wh - 2.2, g2), wm); lin.position.set(along === 'x' ? x + mid : x, 2.2 + (wh - 2.2) / 2, along === 'x' ? z : z + mid); o.add(lin); } });
            parts.forEach(([a, b]) => { const L = b - a; if (L < 0.05) return; const wl = new THREE.Mesh(along === 'x' ? new THREE.BoxGeometry(L, wh, th) : new THREE.BoxGeometry(th, wh, L), wm); wl.position.set(along === 'x' ? x + (a + b) / 2 : x, wh / 2, along === 'x' ? z : z + (a + b) / 2); o.add(wl); });

          };
          side('N', 0, -it.h / 2, it.w, 'x'); side('S', 0, it.h / 2, it.w, 'x'); side('W', -it.w / 2, 0, it.h, 'z'); side('E', it.w / 2, 0, it.h, 'z');
          o.position.set(it.x, 0, it.y);
          o = compact(o);
          break;
        }
        if (T.shape === 'area') { o = new THREE.Mesh(new THREE.PlaneGeometry(it.w, it.h), mat(T.c3d || (T.fill === '#E8EFFC' ? '#3B4A63' : T.fill))); o.rotation.x = -Math.PI / 2; o.position.set(it.x, Math.max(0.01, hgt), it.y); break; }
        const col = T.deck ? '#3A3D44' : T.fill === 'none' ? '#C3CAD4' : T.fill;
        if (T.round) { o = edges(cyl(it.w / 2, it.w / 2, Math.max(0.02, hgt), col, 32)); o.position.set(it.x, Math.max(0.02, hgt) / 2, it.y); }
        else { o = edges(box(it.w, Math.max(0.02, hgt), it.h, col)); o.position.set(it.x, Math.max(0.02, hgt) / 2, it.y); }
      }
    }
    // turn it to its angle (any angle) around its own centre; doors and steps turn themselves
    if (o && rot && !T.round && !o.userData.turned && it.type !== 'door' && it.type !== 'steps') {
      const wrap = new THREE.Group(); wrap.position.set(it.x, 0, it.y);
      o.position.x -= it.x; o.position.z -= it.y; wrap.add(o); wrap.rotation.y = rot; o = wrap;
    }
    if (o) { o.position.y += itemBase(project, s, it); g.add(tag(o, 'item', it.id)); } // sits on the stage / deck under it
    if (o && !T.deck && T.shape !== 'area' && T.shape !== 'room' && T.group !== 'building' && T.shape !== 'text' && T.shape !== 'beam') blobs.push([it.x, it.y, itemBase(project, s, it), Math.max(0.5, (it.w || 1) * 1.35), Math.max(0.5, (it.h || 1) * 1.35), -((Number(it.rot) || 0) * Math.PI) / 180]);
  }
  if (blobs.length) {
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, toneMapped: false }), blobs.length);
    blobs.forEach(([x, y, h, w, d, r], n) => { q.setFromEuler(new THREE.Euler(-Math.PI / 2, r, 0, 'YXZ')); sc.set(w, d, 1); m4.compose(new THREE.Vector3(x, h + 0.006, y), q, sc); im.setMatrixAt(n, m4); });
    im.material.userData.own = true; im.raycast = () => {}; im.renderOrder = 1;
    g.add(im);
  }
}

// ---------- Seating, tables and people (instanced = fast) ----------
// Parts of one table / chair in its own space (centre at 0,0, not turned).
function unitParts(seating, u) {
  const kind = seating.kind, size = u.size ?? seating.size, depth = u.depth ?? seating.depth ?? size, n = u.seats ?? seating.seatsEach;
  const tops = [], chairs = [], standing = [];
  if (kind === 'round' || kind === 'high') {
    tops.push([0, 0, size / 2, kind === 'high' ? 1.1 : 0.76, 'round']);
    if (kind === 'round') {
      const R = size / 2 + 0.35;
      for (let i = 0; i < n; i++) {
        // cabaret: chairs only on the far side, so everyone faces the stage
        const a = seating.arc ? (Math.PI * (0.12 + (0.76 * (i + 0.5)) / n)) : (i / n) * Math.PI * 2;
        chairs.push([Math.cos(a) * R, Math.sin(a) * R, -a - Math.PI / 2]);
      }
    }
    else for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; standing.push([Math.cos(a) * (size / 2 + 0.15), Math.sin(a) * (size / 2 + 0.15), -a - Math.PI / 2]); }
  } else if (kind === 'chair') {
    chairs.push([0, 0, Math.PI]);
  } else {
    tops.push([0, 0, size, 0.76, 'rect', depth]);
    const both = (seating.sides || 1) > 1, back = both ? Math.ceil(n / 2) : n, front = both ? n - back : 0;
    for (let i = 0; i < back; i++) chairs.push([-size / 2 + (size / Math.max(1, back)) * (i + 0.5), depth / 2 + 0.3, Math.PI]);
    for (let i = 0; i < front; i++) chairs.push([-size / 2 + (size / Math.max(1, front)) * (i + 0.5), -depth / 2 - 0.3, 0]);
  }
  return { tops, chairs, standing };
}
const SEAT_GEO = (() => {
  const chair = new THREE.BoxGeometry(0.45, 0.06, 0.45); chair.translate(0, 0.45, 0);
  const back = new THREE.BoxGeometry(0.45, 0.5, 0.05); back.translate(0, 0.72, -0.2);
  const legs = new THREE.BoxGeometry(0.4, 0.42, 0.4); legs.translate(0, 0.21, 0);
  const round = new THREE.CylinderGeometry(1, 1, 1, 28); round.translate(0, -0.5, 0);
  const rect = new THREE.BoxGeometry(1, 1, 1); rect.translate(0, -0.5, 0);
  const body = new THREE.CylinderGeometry(0.17, 0.2, 0.62, 10); body.translate(0, 0.78, 0.04);
  const head = new THREE.SphereGeometry(0.11, 12, 8); head.translate(0, 1.22, 0.04);
  const all = { chair, back, legs, round, rect, body, head };
  Object.values(all).forEach((g) => { g.userData.shared = true; });
  return all;
})();
const PEOPLE = ['#2F3A4F', '#5A3E36', '#1F4E5A', '#6B5B3E', '#3E3550'];
const CHAIR_C = '#C9A55B', CLOTH_C = '#F4F3EF', LEGS_O = { transparent: true, opacity: 0.35 };

/** separate = ids of hand-edited tables to build as their own objects (selected ones, so they can be moved). */
export function buildSeating(g, project, seating, s, separate = new Set()) {
  disposeGroup(g);
  if (!seating || !seating.units.length) return;
  const manual = !!seating.manual;
  const fill = manual ? 0.85 : project.info.pax ? Math.min(1, project.info.pax / Math.max(1, seating.units.length * seating.seatsEach)) : 0.8;
  const L = { chairs: [], tops: [], people: [] }; // world lists: [x, z, yaw, extra..., tableId]
  let seatNo = 0;
  const seated = () => { seatNo += 1; return s.people && ((seatNo * 7) % 10) / 10 < fill; };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  seating.units.forEach((u, ui) => {
    const P = unitParts(seating, u);
    const id = u.id || null;
    if (manual && id && separate.has(id)) {
      // own object: table + chairs + people, so the 3D tools can move / turn / resize it
      const o = new THREE.Group();
      P.tops.forEach((t) => { const m = new THREE.Mesh(t[4] === 'round' ? SEAT_GEO.round : SEAT_GEO.rect, mat(CLOTH_C)); m.scale.set(t[4] === 'round' ? t[2] : t[2], t[3], t[4] === 'round' ? t[2] : t[5]); m.position.set(t[0], t[3], t[1]); o.add(m); });
      P.chairs.forEach((c) => {
        ['chair', 'back'].forEach((k) => { const m = new THREE.Mesh(SEAT_GEO[k], mat(CHAIR_C)); m.position.set(c[0], 0, c[1]); m.rotation.y = c[2]; o.add(m); });
        const lg = new THREE.Mesh(SEAT_GEO.legs, mat('#8C8F96', LEGS_O)); lg.position.set(c[0], 0, c[1]); lg.rotation.y = c[2]; o.add(lg);
        if (seated()) { const m = personMeshes(seatNo, false); m.position.set(c[0], 0, c[1]); m.rotation.y = c[2]; o.add(m); }
      });
      P.standing.forEach((c, k) => { if (!s.people) return; const m = personMeshes(ui * 3 + k, true); m.position.set(c[0], 0, c[1]); m.rotation.y = c[2]; o.add(m); });
      o.position.set(u.x, 0, u.y);
      o.rotation.y = -((u.rot || 0) * Math.PI) / 180;
      tag(o, 'table', id);
      g.add(compact(o));
      return;
    }
    const th = ((u.rot || 0) * Math.PI) / 180, cs = Math.cos(th), sn = Math.sin(th);
    const W = (x, y) => [u.x + x * cs - y * sn, u.y + x * sn + y * cs];
    P.tops.forEach((t) => { const [x, z] = W(t[0], t[1]); L.tops.push([x, z, -th, t[2], t[3], t[4], t[5], id]); });
    P.chairs.forEach((c) => { const [x, z] = W(c[0], c[1]); L.chairs.push([x, z, c[2] - th, id]); if (seated()) L.people.push([x, z, c[2] - th, false, id]); });
    if (s.people) P.standing.forEach((c) => { const [x, z] = W(c[0], c[1]); L.people.push([x, z, c[2] - th, true, id]); });
  });
  const ids = (list, k) => (manual ? list.map((p) => p[k]) : null);
  const inst = (geo, material, list, at) => {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach((p, i) => { at(p, i); mesh.setMatrixAt(i, m4); });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    g.add(mesh);
    return mesh;
  };
  const chairAt = (p) => { e.set(0, p[2] || 0, 0); q.setFromEuler(e); m4.compose(new THREE.Vector3(p[0], 0, p[1]), q, one); };
  [['chair', CHAIR_C], ['back', CHAIR_C], ['legs', '#8C8F96']].forEach(([k, c]) => {
    const m = inst(SEAT_GEO[k], mat(c, k === 'legs' ? LEGS_O : {}), L.chairs, chairAt);
    if (m) m.userData.tableIds = ids(L.chairs, 3);
  });
  // tables with white cloth
  const roundT = L.tops.filter((t) => t[5] === 'round'), rectT = L.tops.filter((t) => t[5] === 'rect');
  const topAt = (t) => { e.set(0, t[2], 0); q.setFromEuler(e); m4.compose(new THREE.Vector3(t[0], t[4], t[1]), q, t[5] === 'round' ? new THREE.Vector3(t[3], t[4], t[3]) : new THREE.Vector3(t[3], t[4], t[6])); };
  const rm = inst(SEAT_GEO.round, mat(CLOTH_C), roundT, topAt); if (rm) rm.userData.tableIds = ids(roundT, 7);
  const xm = inst(SEAT_GEO.rect, mat(CLOTH_C), rectT, topAt); if (xm) xm.userData.tableIds = ids(rectT, 7);
  // real-looking people (men 1.85 m, women 1.65 m), seated or standing; fewer details in big rooms
  if (L.people.length) {
    const detail = L.people.length > 1500 ? 2 : L.people.length > 900 ? 0 : 1;
    const at = (p) => { e.set(0, p[2] || 0, 0); q.setFromEuler(e); m4.compose(new THREE.Vector3(p[0], 0, p[1]), q, one); };
    L.people.forEach((p, i) => { p.sex = (i * 7) % 5 < 2 ? 'F' : 'M'; p.n = i; });
    for (const sex of ['M', 'F']) for (const stand of [false, true]) {
      const list = L.people.filter((p) => p.sex === sex && !!p[3] === stand);
      if (!list.length) continue;
      const G = personGeo(sex, stand ? 'stand' : 'sit', 'guest', detail);
      Object.entries(G).forEach(([part, geo]) => {
        if (part === 'extra') return;
        const m = inst(geo, part === 'shoes' ? PERSON_MAT.shoes : PERSON_MAT.base, list, at);
        if (!m) return;
        if (part !== 'shoes') list.forEach((p, i) => m.setColorAt(i, new THREE.Color(personColour(part, p.n))));
        m.userData.tableIds = ids(list, 4);
        m.raycast = () => {}; // the mouse goes through the crowd (much faster hover and clicks)
      });
    }
  }
}
const PERSON_MAT = { base: new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.8 }), shoes: new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.4 }) };
const SKINS = ['#C99D7E', '#A87554', '#E2B79A', '#8A5A3C', '#B88A68'], HAIRS = ['#1A1410', '#3B2A1E', '#5A4030', '#141210'];
const TOPS = ['#1E2533', '#F1EDE6', '#5A3E36', '#1F4E5A', '#6B2F3A', '#2F3A4F', '#8C8F96', '#3E3550', '#B4235A', '#24324F'];
const BOTTOMS = ['#1A1B1F', '#2B2F38', '#24324F', '#3A3F47', '#4A3B2C'];
function personColour(part, n) {
  const h = (n * 2654435761) >>> 0;
  if (part === 'skin') return SKINS[h % SKINS.length];
  if (part === 'hair') return HAIRS[(h >>> 3) % HAIRS.length];
  if (part === 'top') return TOPS[(h >>> 6) % TOPS.length];
  return BOTTOMS[(h >>> 9) % BOTTOMS.length];
}
function personMeshes(n, stand) {
  const sex = (n * 7) % 5 < 2 ? 'F' : 'M', G = personGeo(sex, stand ? 'stand' : 'sit', 'guest', 1), o = new THREE.Group();
  Object.entries(G).forEach(([part, geo]) => { if (part !== 'extra') o.add(new THREE.Mesh(geo, part === 'shoes' ? PERSON_MAT.shoes : mat(personColour(part, n)))); });
  return o;
}

// ---------- Lighting: trusses and fixtures ----------
const BODY_COLOR = '#1E2026';
const ROD = new THREE.CylinderGeometry(0.012, 0.012, 1, 6, 1, true); ROD.userData.shared = true;
let beeTex = null;
function beeEyeTexture() { // the many small lenses of a bee-eye wash
  if (beeTex) return beeTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#16181D'; x.fillRect(0, 0, 128, 128);
  for (let r = 0; r < 4; r++) for (let k = 0, n = r ? r * 6 : 1; k < n; k++) {
    const an = (k / n) * Math.PI * 2, cx = 64 + Math.cos(an) * r * 17, cy = 64 + Math.sin(an) * r * 17;
    const gr = x.createRadialGradient(cx, cy, 0, cx, cy, 9); gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(0.55, '#AEB7C4'); gr.addColorStop(1, '#16181D');
    x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, 8, 0, Math.PI * 2); x.fill();
  }
  beeTex = new THREE.CanvasTexture(c); beeTex.colorSpace = THREE.SRGBColorSpace;
  return beeTex;
}
const lensMats = {};
function lensMat(kind) {
  if (!lensMats[kind]) {
    lensMats[kind] = kind === 'bee' ? new THREE.MeshBasicMaterial({ toneMapped: false, map: beeEyeTexture(), color: '#D5DBE5' }) : new THREE.MeshLambertMaterial({ color: '#C9D2DE', emissive: '#5A6475', emissiveIntensity: 0.5 });
    lensMats[kind].userData.shared = true;
  }
  return lensMats[kind];
}
const LENS_GEO = {};
const lensGeo = (r) => LENS_GEO[r] || (LENS_GEO[r] = Object.assign(new THREE.CircleGeometry(r, 24), { userData: { shared: true } }));
/**
 * One light. Moving heads have a base, a yoke that pans and a head that tilts; other lights hang in a bracket
 * and turn their can. Heads and cans point at the light's aim point (`target`, in the room) after `aimFixture`.
 */
function fixtureModel(f) {
  const o = new THREE.Group();
  const type = f.type || '';
  const accent = TYPE_COLOR[type] || '#1F5FD6';
  if (type === 'LED Bar') {
    const len = (f.lib && f.lib.optics && f.lib.optics.length) || 1;
    const base = box(len * 0.8, 0.08, 0.2, BODY_COLOR); base.position.y = -0.05; o.add(base);
    const tilt = new THREE.Group(); tilt.position.y = -0.18; o.add(tilt); // the bar turns on its long axis to face where it points
    const bar = box(len, 0.12, 0.14, BODY_COLOR); tilt.add(bar);
    const cells = (f.lib && f.lib.optics && f.lib.optics.cells) || (f.lib && f.lib.optics && f.lib.optics.style === 'strip' ? 0 : 12);
    if (cells) for (let i = 0; i < cells; i++) { const c = box(len / cells - 0.02, 0.02, 0.1, '#C9D2DE', { emissive: '#5A6475', emissiveIntensity: 0.5 }); c.position.set(-len / 2 + (len / cells) * (i + 0.5), -0.07, 0); tilt.add(c); }
    else { const fr = box(len - 0.04, 0.02, 0.1, '#EDEFF2'); fr.position.y = -0.07; tilt.add(fr); }
    o.userData.barTilt = tilt;
    return o;
  }
  const pivot = new THREE.Group(); // turns toward the aim point
  if (type.startsWith('Moving Head')) {
    const wash = type === 'Moving Head Wash';
    const base = box(0.36, 0.14, 0.28, BODY_COLOR); base.position.y = -0.07; o.add(base);
    const yoke = new THREE.Group(); yoke.position.y = -0.14; o.add(yoke);
    const top = box(0.36, 0.04, 0.12, BODY_COLOR); top.position.y = -0.02; yoke.add(top);
    [-0.17, 0.17].forEach((x) => { const arm = box(0.045, 0.32, 0.12, BODY_COLOR); arm.position.set(x, -0.18, 0); yoke.add(arm); });
    pivot.position.y = -0.3; yoke.add(pivot);
    const hg = geo(wash ? 'mhw' : 'mhb', () => { const gg = new THREE.CylinderGeometry(wash ? 0.16 : 0.115, wash ? 0.14 : 0.095, wash ? 0.24 : 0.34, 20); gg.rotateX(Math.PI / 2); return gg; });
    pivot.add(new THREE.Mesh(hg, mat(BODY_COLOR)));
    const lens = new THREE.Mesh(lensGeo(wash ? 0.145 : 0.075), lensMat(wash ? 'bee' : 'glass')); lens.position.z = (wash ? 0.12 : 0.17) + 0.003; pivot.add(lens);
    o.userData.yoke = yoke;
  } else {
    const bracket = box(0.04, 0.22, 0.3, BODY_COLOR); bracket.position.y = -0.11; o.add(bracket);
    pivot.position.y = -0.22; o.add(pivot);
    const cg = geo('par', () => { const gg = new THREE.CylinderGeometry(0.13, 0.11, 0.3, 18); gg.rotateX(Math.PI / 2); return gg; });
    pivot.add(new THREE.Mesh(cg, mat(BODY_COLOR)));
    const lens = new THREE.Mesh(lensGeo(0.115), lensMat(type === 'Profile' || type === 'Followspot' ? 'glass' : 'bee')); lens.position.z = 0.153; pivot.add(lens);
    void accent;
  }
  o.userData.pivot = pivot;
  return o;
}
/** Point a light's yoke (pan) and head (tilt) at a spot in the room. */
function aimFixture(m, target) {
  const { yoke, pivot, barTilt } = m.userData;
  if (barTilt) { // a bar only turns on its long axis: its face points at the target's direction across the bar
    m.updateMatrixWorld(true);
    const lt = m.worldToLocal(target.clone()); const dy = lt.y - barTilt.position.y, dz = lt.z;
    barTilt.rotation.x = Math.atan2(-dz, -dy);
    return;
  }
  if (!pivot) return;
  m.updateMatrixWorld(true);
  if (yoke) {
    const lt = m.worldToLocal(target.clone());
    yoke.rotation.y = Math.atan2(lt.x, lt.z);
    m.updateMatrixWorld(true);
  }
  pivot.lookAt(target);
}

export function buildLx(g, project, fixtures, s) {
  disposeGroup(g);
  const lx = project.lx;
  const metal = { metalness: 0.6, roughness: 0.35 };
  // the truss bracing as thin tubes (pairs of points), like real aluminium truss
  const rods = (pts) => {
    const out = [];
    for (let i = 0; i + 1 < pts.length; i += 2) {
      const a = pts[i], b = pts[i + 1], d = b.clone().sub(a), L = d.length();
      if (L < 1e-4) continue;
      const r = new THREE.Mesh(ROD, mat('#B9BFC8', metal));
      r.scale.set(1, L, 1); r.position.copy(a).add(b).multiplyScalar(0.5);
      r.quaternion.setFromUnitVectors(UP, d.normalize());
      out.push(r);
    }
    return out;
  };
  // a straight box truss `len` long along local +x, centred on its own axis
  const boxTruss = (len, sz = 0.29) => {
    const T = new THREE.Group();
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => {
      const chord = cyl(0.024, 0.024, len, '#C7CCD3', 8, metal);
      chord.rotation.z = Math.PI / 2; chord.position.set(len / 2, (a * sz) / 2, (b * sz) / 2); T.add(chord);
    });
    const pts = [], hs = sz / 2;
    for (let x = 0; x < len - 1e-6; x += 0.5) {
      const x2 = Math.min(len, x + 0.5);
      [[-hs, -hs, -hs, hs], [hs, -hs, hs, hs], [-hs, -hs, hs, -hs], [-hs, hs, hs, hs]].forEach(([y1, z1, y2, z2]) => { pts.push(new THREE.Vector3(x, y1, z1), new THREE.Vector3(x2, y2, z2)); });
    }
    rods(pts).forEach((r) => T.add(r));
    return T;
  };
  // an upright tower from the floor to `h`, with a base plate
  const tower = (h) => {
    const T = boxTruss(h);
    T.rotation.z = Math.PI / 2; // stand it up
    const G = new THREE.Group(); G.add(T);
    const plate = box(0.8, 0.02, 0.8, '#3A3D44'); plate.position.set(0, 0.01, 0); G.add(plate);
    return G;
  };
  for (const t of lx.trusses) {
    const trim = Number(t.trim) || 6, k = t.kind || 'straight';
    const root = new THREE.Group();
    if (k === 'tower') {
      const tw = tower(trim); root.add(tw);
      root.position.set(t.x, 0, t.y);
    } else if (k === 'circle') {
      const R = t.len / 2, sz = 0.29;
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(R + (b * sz) / 2, 0.024, 6, 64), mat('#C7CCD3', metal));
        ring.rotation.x = Math.PI / 2; ring.position.y = (a * sz) / 2; root.add(ring);
      });
      const n = Math.max(12, Math.round((Math.PI * t.len) / 0.5)), pts = [];
      for (let i = 0; i < n; i++) { const a1 = (i / n) * Math.PI * 2, a2 = ((i + 1) / n) * Math.PI * 2; [[R - sz / 2, R + sz / 2]].forEach(([r0, r2]) => { pts.push(new THREE.Vector3(Math.cos(a1) * r0, -sz / 2, Math.sin(a1) * r0), new THREE.Vector3(Math.cos(a2) * r2, sz / 2, Math.sin(a2) * r2)); }); }
      rods(pts).forEach((r) => root.add(r));
      root.position.set(t.x, trim, t.y);
    } else {
      root.add(boxTruss(t.len));
      if (k === 'goalpost') [0, t.len].forEach((x) => { const tw = tower(trim - 0.15); tw.position.set(x, -trim, 0); root.add(tw); });
      root.position.set(t.x, trim, t.y); // origin on the truss itself, so the Height handle sits on it
      root.rotation.y = -((Number(t.angle ?? (t.dir === 'v' ? 90 : 0))) * Math.PI) / 180;
    }
    tag(root, 'truss', t.id);
    g.add(compact(root));
  }
  for (const f of fixtures) {
    if (!f.placed || f.placed.pos === 'Parking') continue;
    const h = hangHeight(f, lx.trusses);
    const onFloor = h < 1;
    const m = fixtureModel(f);
    const y = onFloor ? floorAt(project, s, f.placed.x, f.placed.y) : h - 0.15;
    m.position.set(f.placed.x, y, f.placed.y);
    m.rotation.y = -((f.placed.rot || 0) * Math.PI) / 180;
    if (onFloor) m.rotation.x = Math.PI; // floor lights stand upright
    // heads point where the light is focused; with no focus yet, hung lights look down and floor lights look up
    const st = lx.show && lx.show.state && lx.show.state[f.key];
    const az = st && st.az !== undefined && st.az !== null && st.az !== '' ? Number(st.az) : (onFloor && !(st && st.ax !== undefined) ? 50 : undefined);
    const tgt = st && st.ax !== undefined && st.ay !== undefined
      ? new THREE.Vector3(st.ax, az !== undefined ? floorAt(project, s, st.ax, st.ay) + az : floorAt(project, s, st.ax, st.ay) + 1, st.ay)
      : new THREE.Vector3(f.placed.x, y + (onFloor ? 6 : -6), f.placed.y + 0.001);
    aimFixture(m, tgt);
    tag(m, 'fixture', f.key);
    g.add(compact(m));
  }
}

// ---------- SHOW LIGHT in 3D: haze beams + floor spots ----------
const goboTex = {};
// The client-logo gobo (Show Light → Custom gobo): the soft pool of light cut by the logo mask.
const logoTex = new Map();
function logoTexture(lg) {
  if (!lg || !lg.data) return goboTexture('open');
  if (logoTex.has(lg.data)) return logoTex.get(lg.data);
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const img = new Image();
  img.onload = () => {
    const x = c.getContext('2d');
    const grad = x.createRadialGradient(128, 128, 4, 128, 128, 128);
    grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.6, 'rgba(255,255,255,0.85)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = grad; x.fillRect(0, 0, 256, 256);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(img, 0, 0, 256, 256);
    t.needsUpdate = true; window.dispatchEvent(new Event('oneplot:redraw'));
  };
  img.src = lg.data;
  if (logoTex.size > 6) logoTex.clear();
  logoTex.set(lg.data, t);
  return t;
}
function goboTexture(kind) {
  if (goboTex[kind]) return goboTex[kind];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  // a real pool of light: hot in the middle, soft at the edge (a hard-edged gobo still keeps its shape)
  const grad = x.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.45, 'rgba(255,255,255,0.78)'); grad.addColorStop(0.8, 'rgba(255,255,255,0.32)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = grad; x.fillRect(0, 0, 128, 128);
  x.globalCompositeOperation = 'destination-in';
  x.fillStyle = '#fff';
  if (kind === 'dots') { [[64, 64], [64, 28], [64, 100], [33, 46], [95, 46], [33, 82], [95, 82]].forEach(([a, b]) => { x.beginPath(); x.arc(a, b, 11, 0, Math.PI * 2); x.fill(); }); }
  else if (kind === 'stripes') { for (let i = 0; i < 5; i++) x.fillRect(4 + i * 26, 0, 14, 128); }
  else if (kind === 'breakup') { x.beginPath(); x.ellipse(50, 50, 30, 18, 0.5, 0, Math.PI * 2); x.ellipse(86, 84, 26, 16, -0.4, 0, Math.PI * 2); x.ellipse(40, 92, 14, 10, 0.2, 0, Math.PI * 2); x.ellipse(92, 38, 12, 9, 0, 0, Math.PI * 2); x.fill(); }
  else if (GOBO_SHAPES[kind]) { x.save(); x.scale(128, 128); x.fill(new Path2D(GOBO_SHAPES[kind]), 'evenodd'); x.restore(); }
  else { x.fillRect(0, 0, 128, 128); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  goboTex[kind] = t;
  return t;
}
const UP = new THREE.Vector3(0, 1, 0);
function beamMesh(from, to, r0, r1, color, opacity) {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = dir.length() || 0.001;
  const geo = new THREE.CylinderGeometry(r1, r0, len, 24, 1, true);
  const m = new THREE.MeshBasicMaterial({ toneMapped: false, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  m.userData.own = true;
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.copy(from).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.clone().normalize().negate());
  return mesh;
}
// Beams are kept in a pool and only moved / recoloured on every animation frame (no rebuilding).
// A beam in haze: an open tube, as wide as the lens at the light (+0.5 y) and the beam's spread at the floor (-0.5 y).
// The shader makes it brighter near the lens and fading toward the floor, with soft edges (like a real visualiser).
const CONE = new THREE.CylinderGeometry(1, 1, 1, 24, 6, true); CONE.userData.shared = true;
const SPOT = new THREE.PlaneGeometry(1, 1); SPOT.userData.shared = true;
const BALL = new THREE.SphereGeometry(0.08, 12, 8); BALL.userData.shared = true;
const glow = () => { const m = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); m.userData.own = true; return m; };
const BEAM_VERT = `
uniform float lens; uniform float hard;
varying float vT; varying vec3 vN; varying vec3 vV;
void main() {
  vT = position.y + 0.5;                                   // 0 at the floor, 1 at the lens
  vec3 p = position;
  p.xz *= mix(1.0, lens, vT);                              // narrow to the lens size at the light
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vV = normalize(-mv.xyz);
  vN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}`;
const BEAM_FRAG = `
uniform vec3 color; uniform float opacity; uniform float hard;
varying float vT; varying vec3 vN; varying vec3 vV;
void main() {
  float edge = abs(dot(normalize(vN), normalize(vV)));       // 1 = looking through the middle of the beam
  float core = pow(edge, mix(1.8, 0.9, hard));                // soft edges (tight beams stay solid)
  float along = mix(0.18, 1.0, pow(vT, 1.3));                 // brightest at the lens, fades to the floor
  float tip = smoothstep(0.0, 0.06, vT);                      // no hard line where it meets the floor
  gl_FragColor = vec4(color, opacity * core * along * tip);
  #include <colorspace_fragment>
}`;
const beamMat = () => {
  const m = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color() }, opacity: { value: 0.2 }, lens: { value: 0.1 }, hard: { value: 0 } },
    vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  m.userData.own = true; return m;
};
// the glow of the lens itself (seen from the audience)
let lensTex = null;
function lensTexture() {
  if (lensTex) return lensTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  lensTex = new THREE.CanvasTexture(c); lensTex.colorSpace = THREE.SRGBColorSpace;
  return lensTex;
}
export function buildBeams(g, project, fixtures, s, t, quality = 'best') {
  const pool = g.userData.pool || (g.userData.pool = { cones: [], spots: [], balls: [], lenses: [], extra: [] });
  if (!pool.lenses) pool.lenses = [];
  pool.extra.forEach((m) => { g.remove(m); m.geometry.dispose(); m.material.dispose(); });
  pool.extra = [];
  let ci = 0, si = 0, bi = 0, li = 0;
  const take = (list, make) => (i) => { let m = list[i]; if (!m) { m = make(); list.push(m); g.add(m); } m.visible = true; return m; };
  const cone = take(pool.cones, () => new THREE.Mesh(CONE, beamMat()));
  const lensGlow = take(pool.lenses, () => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ toneMapped: false, map: lensTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); sp.material.userData.own = true; return sp; });
  const spot = take(pool.spots, () => { const m = new THREE.Mesh(SPOT, glow()); m.material.side = THREE.FrontSide; m.rotation.order = 'YXZ'; return m; });
  const ball = take(pool.balls, () => new THREE.Mesh(BALL, new THREE.MeshBasicMaterial()));
  const show = { ...emptyShow(), ...(project.lx.show || {}) };
  const list = fixtures.filter(isLit).map((f) => ({ f, ...beamOf(f, show.state, project.venue) }));
  const n = list.length || 1;
  const c = { x: list.reduce((a, b) => a + b.ax, 0) / n, y: list.reduce((a, b) => a + b.ay, 0) / n };
  const haze = Math.max(0, Math.min(1, Number(s.haze)));
  const dir = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3();
  const plan = movePlan(list, show);
  // many beams on top of each other add up to white: scale each one down as the rig gets bigger
  const lit = list.filter((b) => b.intensity > 0).length || 1;
  const dense = Math.max(0.32, Math.min(1, 3.2 / Math.sqrt(lit)));
  const room = { w: Number(project.venue.width) || 30, l: Number(project.venue.length) || 20, c: Number(s.wallH) || 6 };
  list.forEach((b, i) => {
    const m = t !== null && t !== undefined ? moveAim(plan[i].move, t, plan[i].i, plan[i].n, { x: b.ax, y: b.ay }, plan[i].c) : { x: b.ax, y: b.ay };
    const h = hangHeight(b.f, project.lx.trusses);
    const onFloor = h < 1;
    const fx = b.f.placed.x, fy = b.f.placed.y;
    const base = onFloor ? floorAt(project, s, fx, fy) : h - 0.15;
    // the lens: where the head (or can, or bar face) is, pushed out along the beam
    const type = b.f.type || '';
    const mover = type.startsWith('Moving Head'), bar = type === 'LED Bar';
    const drop = bar ? 0.18 : mover ? 0.44 : 0.22; // base to the turning point, as built in fixtureModel
    const pivotY = onFloor ? base + drop : base - drop;
    const lensOff = bar ? 0.07 : mover ? (type === 'Moving Head Wash' ? 0.13 : 0.18) : 0.16;
    const aimZ = b.az !== undefined ? floorAt(project, s, m.x, m.y) + b.az : floorAt(project, s, m.x, m.y);
    dir.set(m.x - fx, aimZ - pivotY, m.y - fy); if (dir.lengthSq() < 1e-6) dir.set(0, onFloor ? 1 : -1, 0); dir.normalize();
    const lens = new THREE.Vector3(fx, pivotY, fy).addScaledVector(dir, lensOff);
    const srcY = lens.y;
    const outside = m.x < 0 || m.x > room.w || m.y < 0 || m.y > room.l; // light stays inside the room: stop at the wall
    const end = b.az !== undefined ? beamEnd(lens.x, lens.z, lens.y, m.x, m.y, aimZ, room) : outside ? beamEnd(lens.x, lens.z, lens.y, m.x, m.y, Math.max(0.06, aimZ), room) : null;
    const mx = end ? end.x : m.x, my = end ? end.y : m.y;
    const drawn = beamShapes({ ...b, fx, fy, mx, my }, b.f, t || 0, Math.max(0.5, srcY));
    const a = Math.max(0, Math.min(1, b.intensity / 100));
    if (a > 0.01) {
      const lg = lensGlow(li++);
      lg.position.copy(lens).addScaledVector(dir, 0.02);
      const sz = (drawn.optics.style === 'cells' || drawn.optics.style === 'strip' ? 0.5 : 0.75) * (0.55 + 0.45 * a);
      lg.scale.set(sz, sz, 1);
      lg.material.color.set(b.color); lg.material.opacity = 0.9 * a;
    }
    (a > 0.01 ? drawn.shapes : []).forEach((sh) => {
      if (sh.kind === 'cone') {
        if (haze <= 0 || (quality === 'smooth' && sh.faint)) return;
        from.set(sh.x0 + (lens.x - fx), srcY, sh.y0 + (lens.z - fy));
        if (end) { // aimed up: the beam runs on to the ceiling or a wall
          const e = sh.cell ? beamEnd(from.x, from.z, from.y, from.x + (mx - lens.x), from.z + (my - lens.z), end.z, room) : end;
          to.set(e.x, e.z, e.y);
          sh.r = Math.max(0.12, from.distanceTo(to) * Math.tan(((drawn.width / 2) * Math.PI) / 180));
          sh.end = e;
        } else to.set(sh.x1, floorAt(project, s, sh.x1, sh.y1) + 0.02, sh.y1);
        dir.subVectors(from, to); const len = dir.length() || 0.001;
        const mesh = cone(ci++);
        mesh.position.copy(to).addScaledVector(dir, 0.5);
        mesh.scale.set(sh.r, len, sh.r);
        mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
        const u = mesh.material.uniforms;
        u.color.value.set(b.color);
        const cellK = sh.cell ? 2.2 / Math.sqrt(sh.cell) : 1; // a bar's cells share its light
        u.opacity.value = (sh.faint ? 0.22 : sh.hard ? 1 : 0.42) * a * haze * dense * cellK;
        u.lens.value = Math.min(1, (sh.w0 !== undefined ? sh.w0 * 1.4 : 0.09) / Math.max(0.05, sh.r));
        u.hard.value = sh.hard ? 1 : 0;
      } else if (sh.kind === 'spot') {
        const mesh = spot(si++);
        if (end) { // a pool on the ceiling or a wall, facing back into the room
          const e = end, off = 0.03;
          const pos = { floor: [e.x, e.z + off, e.y, -Math.PI / 2, 0], ceiling: [e.x, e.z - off, e.y, Math.PI / 2, 0], 'wall-x0': [e.x + off, e.z, e.y, 0, Math.PI / 2], 'wall-x1': [e.x - off, e.z, e.y, 0, -Math.PI / 2], 'wall-y0': [e.x, e.z, e.y + off, 0, 0], 'wall-y1': [e.x, e.z, e.y - off, 0, Math.PI] }[e.n];
          mesh.position.set(pos[0], pos[1], pos[2]); mesh.rotation.set(pos[3], pos[4], 0); mesh.rotateZ(sh.rot || 0);
          const r = Math.max(0.2, (e.dist || 4) * Math.tan(((drawn.width / 2) * Math.PI) / 180));
          sh.r = sh.cell ? sh.r : r;
        } else {
          mesh.position.set(sh.x, floorAt(project, s, sh.x, sh.y) + 0.02, sh.y);
          mesh.rotation.set(-Math.PI / 2, 0, 0); mesh.rotateZ(sh.rot || 0);
        }
        mesh.scale.set(sh.r * 2.1, sh.r * 2.1, 1);
        mesh.material.map = sh.gobo === 'logo' ? logoTexture(project.lx.show && project.lx.show.logoGobo) : goboTexture(sh.gobo || 'open'); mesh.material.needsUpdate = mesh.material.userData.lastMap !== mesh.material.map; mesh.material.userData.lastMap = mesh.material.map;
        mesh.material.color.set(b.color);
        mesh.material.opacity = (sh.soft ? 0.36 : 0.55) * a * Math.max(0.45, dense) * (sh.cell ? 1.6 / Math.sqrt(sh.cell) : 1);
      } else if (sh.kind === 'strip') {
        const shape = new THREE.Shape(sh.pts.map((q) => new THREE.Vector2(q.x, q.y)));
        const m3 = glow(); m3.color.set(b.color); m3.opacity = 0.3 * a * dense;
        const plate = new THREE.Mesh(new THREE.ShapeGeometry(shape), m3);
        plate.rotation.x = Math.PI / 2; plate.position.y = floorAt(project, s, sh.x1, sh.y1) + 0.02;
        g.add(plate); pool.extra.push(plate);
      }
    });
    if (getSettings().aimDots === false) return; // aim points hidden (Show Light → Show aim points)
    const hb = ball(bi++);
    hb.material.color.set(b.color);
    if (end) hb.position.set(end.x, Math.min(room.c - 0.15, Math.max(0.15, end.z)), end.y);
    else hb.position.set(b.ax, floorAt(project, s, b.ax, b.ay) + 0.15, b.ay);
    hb.userData.pick = { kind: 'aim', id: b.f.key };
  });
  for (let i = ci; i < pool.cones.length; i++) pool.cones[i].visible = false;
  for (let i = si; i < pool.spots.length; i++) pool.spots[i].visible = false;
  for (let i = bi; i < pool.balls.length; i++) { pool.balls[i].visible = false; pool.balls[i].userData.pick = null; }
  for (let i = li; i < pool.lenses.length; i++) pool.lenses[i].visible = false;
}
export function hideBeams(g) {
  const pool = g.userData.pool; if (!pool) return;
  [...pool.cones, ...pool.spots, ...pool.balls, ...(pool.lenses || [])].forEach((m) => { m.visible = false; });
  pool.extra.forEach((m) => { g.remove(m); m.geometry.dispose(); m.material.dispose(); });
  pool.extra = [];
}

// ---------- Sound ----------
export function buildSound(g, project, soundLib, s) {
  disposeGroup(g);
  for (const it of project.sound.items) {
    const o = new THREE.Group();
    const fy = floorAt(project, s, it.x, it.y);
    const lib = soundLib.find((l) => l.id === it.libId);
    const t = it.kind === 'speaker' ? (lib && lib.type) || '' : it.kind;
    if (t === 'Line array') {
      const n = 8;
      for (let i = 0; i < n; i++) { const el = edges(box(0.9, 0.26, 0.5, '#1A1B1F'), '#3A3D44'); el.position.y = -0.15 - i * 0.27; el.rotation.x = (i * 0.6 * Math.PI) / 180; o.add(el); }
      const frame = box(1.0, 0.08, 0.6, '#2B2D33'); o.add(frame);
      o.position.y = Number(it.height) || 8;
    } else if (t === 'Subwoofer') {
      const sub = edges(box(1.1, 0.55, 0.75, '#18191C'), '#3A3D44'); sub.position.y = 0.28; o.add(sub);
      o.position.y = fy;
    } else if (t === 'Monitor') {
      const w = edges(box(0.6, 0.35, 0.45, '#18191C'), '#3A3D44'); w.position.y = 0.18; w.rotation.x = -0.45; o.add(w);
      o.position.y = fy;
    } else if (it.kind === 'mic') {
      const pole = cyl(0.012, 0.012, 1.45, '#2B2D33', 6); pole.position.y = 0.72; o.add(pole);
      const base = cyl(0.13, 0.13, 0.02, '#2B2D33', 12); base.position.y = 0.01; o.add(base);
      const mic = cyl(0.025, 0.018, 0.18, '#5B6170', 8); mic.position.set(0, 1.45, 0.06); mic.rotation.x = 1.2; o.add(mic);
      o.position.y = fy;
    } else if (it.kind === 'console') { // the real desk (M32 / X32 / WING); its own draped table when it is not on one
      const onTable = project.items.some((i) => itemType(i.type).top && inItem(i, it.x, it.y));
      if (!onTable) o.add(standTable(1.6, 0.8));
      const d = soundDesk(it.model || 'M32'); d.position.y = onTable ? 0 : 0.75; o.add(d);
      o.position.y = fy;
    } else if (it.kind === 'stagebox' || it.kind === 'amp') {
      const r = edges(box(0.6, it.kind === 'amp' ? 1.2 : 0.4, 0.6, '#202227')); r.position.y = it.kind === 'amp' ? 0.6 : 0.2; o.add(r);
      o.position.y = fy;
    } else {
      // point source top / fill / delay: box on a stand (or flown / ground)
      const cab = edges(box(0.45, 0.7, 0.4, '#18191C'), '#3A3D44');
      if (it.mount === 'flown') { cab.position.y = -0.4; o.position.y = Number(it.height) || 6; }
      else if (it.mount === 'stand') { const pole = cyl(0.025, 0.025, 1.6, '#2B2D33', 6); pole.position.y = 0.8; o.add(pole); cab.position.y = 1.95; o.position.y = fy; }
      else { cab.position.y = 0.35; o.position.y = fy; }
      o.add(cab);
    }
    o.position.x = it.x; o.position.z = it.y;
    o.rotation.y = ((it.rot || 0) * Math.PI) / 180;
    tag(o, 'sitem', it.id);
    g.add(compact(o));
  }
}

// ---------- Utilities: cable runs (coloured by type), power, rigging, crew, safety ----------
export function buildUtil(g, project, s) {
  disposeGroup(g);
  for (const cb of project.sound.cables) {
    const pts = cb.points.map((p) => new THREE.Vector3(p.x, floorAt(project, s, p.x, p.y) + 0.03, p.y));
    if (pts.length > 1) g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: cableColor(cb.type) })));
  }
  for (const it of (project.util && project.util.items) || []) {
    const T = utilType(it.type);
    const w = it.w, d = it.h, urot = -((Number(it.rot) || 0) * Math.PI) / 180;
    const fy = floorAt(project, s, it.x, it.y);
    let o;
    if (T.z === 'ceiling') {
      // hang point / motor: a small block under the ceiling with a chain down
      o = new THREE.Group();
      const blk = box(0.3, 0.35, 0.3, T.color); blk.position.y = s.wallH - 0.6; o.add(blk);
      const chain = cyl(0.015, 0.015, 0.4, '#8A8F96'); chain.position.y = s.wallH - 0.2; o.add(chain);
      o.position.set(it.x, 0, it.y);
      o = compact(o);
    } else if (T.id === 'exit') {
      o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat('#12B76A', { transparent: true, opacity: 0.55 })); o.rotation.x = -Math.PI / 2; o.rotation.z = urot; o.position.set(it.x, fy + 0.015, it.y);
    } else {
      o = edges(box(w, T.z, d, T.color)); o.position.set(it.x, fy + T.z / 2, it.y); o.rotation.y = urot;
    }
    g.add(tag(o, 'uitem', it.id));
  }
}

// ---------- LED walls and screens ----------
let contentTex = null, contentSrc = null;
// Average colour of what the LED walls show (for their glow on the room).
const avgCache = new Map();
function ledColour(led, tp, w) {
  if (tp || w.pattern) return '#C8D0E0';
  if (led.video) return '#6E86C8';
  const src = led.content;
  if (!src) return '#2A3A70';
  if (avgCache.has(src)) return avgCache.get(src);
  avgCache.set(src, '#8090B0');
  const img = new Image();
  img.onload = () => {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 8, 8);
      const d = g.getImageData(0, 0, 8, 8).data; let r = 0, gg = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
      const n = d.length / 4, col = new THREE.Color(r / n / 255, gg / n / 255, b / n / 255);
      const hsl = {}; col.getHSL(hsl); col.setHSL(hsl.h, Math.min(1, hsl.s * 1.3), Math.max(0.45, hsl.l)); // keep it bright enough to light the room
      avgCache.set(src, '#' + col.getHexString());
      window.dispatchEvent(new Event('oneplot:ledcolour'));
    } catch { /* ignore */ }
  };
  img.src = src;
  return avgCache.get(src);
}
function content(led) {
  if (!led.content) return null;
  if (contentSrc !== led.content) { contentSrc = led.content; contentTex = new THREE.TextureLoader().load(led.content, () => window.dispatchEvent(new Event('oneplot:redraw'))); contentTex.colorSpace = THREE.SRGBColorSpace; }
  return contentTex;
}
// TEST PATTERN (model/ledPattern.js) as a texture
const testTex = new Map();
function testPattern(o) {
  const key = JSON.stringify(o);
  if (testTex.has(key)) return testTex.get(key);
  const t = new THREE.CanvasTexture(ledTestCanvas(o)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (testTex.size > 24) { const [k0, v0] = testTex.entries().next().value; v0.dispose(); testTex.delete(k0); } // drop the oldest, not all
  testTex.set(key, t);
  return t;
}
let vidTex = null, vidUrl = null;
function videoTex(url) {
  if (!url) return null;
  if (vidUrl !== url) { if (vidTex) vidTex.dispose(); vidUrl = url; const v = videoPlayer(url); vidTex = new THREE.VideoTexture(v); vidTex.colorSpace = THREE.SRGBColorSpace; }
  return vidTex;
}

/** Returns true when a video is playing on the walls (the 3D view then keeps redrawing). */
export function buildLed(g, project, ledLib, s, video = null) {
  disposeGroup(g);
  const test = !!project.led.testPattern;
  const vt = !test && project.led.video && video ? videoTex(video) : null;
  const tex = test ? null : vt || content(project.led);
  for (const w of project.led.walls) {
    const sp = wallSpec(w, ledLib);
    const W = sp.widthM || 1, H = sp.heightM || 1;
    const fy = floorAt(project, s, w.x, w.y);
    const bottom = fy + wallElev(w);
    const o = new THREE.Group();
    const lib0 = ledLib.find((l) => l.id === w.libId);
    const tp = test ? testPattern({ name: w.name, pxW: sp.pxW, pxH: sp.pxH, widthM: W, heightM: H, panelW: lib0 ? lib0.panelW / 1000 : 0, panelH: lib0 ? lib0.panelH / 1000 : 0, pitch: lib0 ? lib0.pitch : 0 }) : null;
    const screenMat = tp ? new THREE.MeshBasicMaterial({ toneMapped: false, map: tp }) : tex ? new THREE.MeshBasicMaterial({ toneMapped: false, map: tex }) : new THREE.MeshStandardMaterial({ color: '#10131A', emissive: '#1B2340', emissiveIntensity: 0.5, roughness: 0.4 });
    screenMat.userData.own = true;
    const curve = Number(w.curve) || 0;
    if (curve > 0) {
      const th = (curve * Math.PI) / 180, R = W / th;
      const geo = new THREE.CylinderGeometry(R, R, H, 32, 1, true, Math.PI - th / 2, th);
      const face = new THREE.Mesh(geo, screenMat); face.material.side = THREE.DoubleSide;
      face.position.set(0, H / 2, R - 0.05);
      o.add(face);
    } else {
      const back = box(W, H, 0.09, '#0C0D10'); back.position.set(0, H / 2, -0.05); o.add(back);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), screenMat); face.position.set(0, H / 2, 0.001); o.add(face);
      // panel seams
      const lib = ledLib.find((l) => l.id === w.libId);
      if (lib && !tex && !tp) {
        const pw = lib.panelW / 1000, ph = lib.panelH / 1000;
        const pts = [];
        for (let x = -W / 2; x <= W / 2 + 1e-6; x += pw) pts.push(new THREE.Vector3(x, 0, 0.004), new THREE.Vector3(x, H, 0.004));
        for (let y = 0; y <= H + 1e-6; y += ph) pts.push(new THREE.Vector3(-W / 2, y, 0.004), new THREE.Vector3(W / 2, y, 0.004));
        o.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#2A3350' })));
      }
    }
    if (w.mount !== 'flown' && bottom > fy + 0.01) { const leg = box(0.1, bottom - fy, 0.1, '#2B2D33'); leg.position.set(0, -(bottom - fy) / 2, -0.1); o.add(leg); }
    const frame = w.frame || 'none';
    if (frame === 'ground') { // ground-stack frame: base feet, uprights behind, a solid box truss header on top
      const tr = '#B9BFC7', depth = 0.3, up = bottom - fy;
      [-W / 2 - 0.15, W / 2 + 0.15].forEach((x) => {
        const u = box(0.29, H + up + 0.3, 0.29, tr); u.position.set(x, (H + up + 0.3) / 2 - up, -0.2); o.add(u);
        const ft = box(0.6, 0.08, 1.4, '#3A3D44'); ft.position.set(x, -up + 0.04, -0.3); o.add(ft);
      });
      const hd = box(W + 0.6, 0.29, depth, tr); hd.position.set(0, H + 0.3 - 0.145, -0.2); o.add(hd);
      const bk = box(W, 0.05, 0.05, '#3A3D44'); bk.position.set(0, H + 0.02, -0.12); o.add(bk);
    } else if (frame === 'flying') { // flying bar on top, chain hoists to the roof
      const bar = box(W + 0.1, 0.1, 0.12, '#2B2D33'); bar.position.set(0, H + 0.08, -0.05); o.add(bar);
      const roof = s.wallH - bottom;
      [-W / 3, W / 3].forEach((x) => {
        const motor = box(0.22, 0.3, 0.22, '#1A1B1F'); motor.position.set(x, Math.min(roof - 0.4, H + 1.2), -0.05); o.add(motor);
        const ch = cyl(0.008, 0.008, Math.max(0.1, motor.position.y - H - 0.1), '#9AA1AB', 4); ch.position.set(x, (H + 0.13 + motor.position.y - 0.15) / 2, -0.05); o.add(ch);
        const sl = cyl(0.01, 0.01, Math.max(0.05, roof - motor.position.y - 0.15), '#9AA1AB', 4); sl.position.set(x, (motor.position.y + 0.15 + roof) / 2, -0.05); o.add(sl);
      });
    }
    // glow / spill on the stage and audience, in the colour of the content (only in SHOW LIGHT)
    const bright = (w.bright ?? 80) / 100;
    if (screenMat.isMeshBasicMaterial) screenMat.color.setScalar(0.25 + 0.75 * bright); else screenMat.emissiveIntensity = 0.5 * bright;
    const glow = new THREE.SpotLight(ledColour(project.led, tp, w), 0, 40, 1.15, 0.9, 1.4);
    glow.userData.ledGlow = { power: (6 + W * H * 1.6) * bright };
    glow.position.set(0, H / 2, 0.4); glow.target.position.set(0, -bottom + 0.2, 9);
    glow.castShadow = false; glow.shadow.mapSize.set(512, 512); glow.shadow.radius = 4; glow.shadow.bias = -0.0005; glow.shadow.camera.near = 0.3; glow.shadow.camera.far = 40;
    o.add(glow, glow.target);
    o.position.set(w.x, bottom, w.y); // origin at the bottom edge: Height / Scale handles sit on the wall
    o.rotation.y = -((w.rot || 0) * Math.PI) / 180;
    g.add(tag(o, 'wall', w.id));
  }
  for (const t of project.led.screens) {
    const W = tvWidth(t.size), H = tvHeight(t.size);
    const fy = floorAt(project, s, t.x, t.y);
    const o = new THREE.Group();
    const wedge = t.mount === 'Floor wedge', trolley = t.mount === 'Trolley';
    const centre = t.mount === 'Prompter stand' ? 0.75 : wedge ? 0.18 + H * 0.3 : t.mount === 'Wall' ? 2.0 : t.mount === 'Truss' ? 3.5 : trolley ? 1.05 + H / 2 : 1.5;
    const showPat = test || t.pattern === true || (t.pattern === undefined && !tex); // a TV with nothing to show shows its test pattern
    const stp = showPat ? testPattern({ name: `${t.size}" screen`, pxW: 1920, pxH: 1080, widthM: W, heightM: H, maxPx: 512 }) : null; // shared by every TV of that size
    const sm = stp ? new THREE.MeshBasicMaterial({ toneMapped: false, map: stp }) : tex ? new THREE.MeshBasicMaterial({ toneMapped: false, map: tex }) : new THREE.MeshStandardMaterial({ color: '#0F1218', emissive: '#18223A', emissiveIntensity: 0.6 });
    sm.userData.own = true;
    const body = box(W + 0.04, H + 0.04, 0.06, '#121317'); body.position.y = fy + centre; o.add(body);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), sm); face.position.set(0, fy + centre, 0.031); o.add(face);
    if (t.mount === 'Prompter stand') { body.rotation.x = -0.6; face.rotation.x = -0.6; face.position.z = 0.03; }
    if (wedge) { // lying in a black floor wedge, tilted up at the presenter
      body.rotation.x = -1.05; face.rotation.x = -1.05; face.position.z = 0.031 * Math.cos(1.05); face.position.y += 0.031 * Math.sin(1.05);
      const wg = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, W + 0.1, 3, 1), mat('#141518')); wg.rotation.z = Math.PI / 2; wg.scale.set(1, 1, 0.9); wg.position.set(0, fy + 0.12, -0.12); o.add(wg);
    }
    if (trolley) { // TV trolley: two uprights, a shelf, four wheels
      [-0.22, 0.22].forEach((x) => { const p = cyl(0.025, 0.025, centre + H / 2 - 0.1, '#2B2D33', 8); p.position.set(x, fy + (centre + H / 2 - 0.1) / 2, -0.08); o.add(p); });
      const sh = box(0.55, 0.02, 0.35, '#2B2D33'); sh.position.set(0, fy + 0.5, -0.02); o.add(sh);
      const base = box(0.9, 0.05, 0.6, '#2B2D33'); base.position.set(0, fy + 0.1, -0.08); o.add(base);
      [[-0.4, -0.33], [0.4, -0.33], [-0.4, 0.17], [0.4, 0.17]].forEach(([x, z]) => { const wl = cyl(0.04, 0.04, 0.03, '#111214', 12); wl.rotation.z = Math.PI / 2; wl.position.set(x, fy + 0.04, z); o.add(wl); });
    }
    if (t.mount === 'Stand' || t.mount === 'Prompter stand') { const pole = cyl(0.03, 0.03, centre, '#2B2D33', 8); pole.position.y = fy + centre / 2; o.add(pole); const ft = box(0.7, 0.04, 0.5, '#2B2D33'); ft.position.y = fy + 0.02; o.add(ft); }
    o.position.set(t.x, 0, t.y);
    o.rotation.y = -((t.rot || 0) * Math.PI) / 180;
    tag(o, 'screen', t.id);
    g.add(compact(o));
  }
  return !!vt;
}

export { disposeGroup };
// Bottom edge of an LED wall in 3D (floor / stage / riser height + its own height above it).
export function wallBottom(project, s, w) { return floorAt(project, s, w.x, w.y) + wallElev(w); }
