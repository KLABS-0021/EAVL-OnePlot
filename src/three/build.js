// Builds the 3D model of the venue from the 2D layout (metres: plan x → 3D x, plan y → 3D z, height → 3D y).
// Everything is simple low-poly shapes at real sizes, in a clean "SketchUp" style.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { roomPolygon, stageRect } from '../model/project.js';
import { itemBox } from '../model/items.js';
import { TYPE_COLOR } from '../model/lx.js';
import { wallSpec, tvWidth, tvHeight } from '../model/led.js';
import { beamOf, beamShapes, hangHeight, isLit, moveAim, emptyShow } from '../model/showlight.js';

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
  const l = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 30), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.55 }));
  mesh.add(l);
  return mesh;
}
function disposeGroup(g) {
  g.traverse((o) => {
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    if (o.material && o.material.userData && o.material.userData.own) o.material.dispose();
  });
  g.clear();
}

// Floor height at a point: the stage deck, a riser, or the room floor.
export function floorAt(project, s, x, y) {
  const st = stageRect(project.venue);
  if (st && x >= st.x && x <= st.x + st.w && y >= st.y && y <= st.y + st.h) return s.stageH;
  for (const it of project.items) {
    if (it.type !== 'riser') continue;
    const b = itemBox(it);
    if (Math.abs(x - it.x) <= b.w / 2 && Math.abs(y - it.y) <= b.h / 2) return 0.4;
  }
  return 0;
}

// ---------- Room, stage, building items ----------
export function buildRoom(g, project, s) {
  disposeGroup(g);
  const v = project.venue;
  const poly = roomPolygon(v);
  // floor (carpet)
  const shape = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, y)));
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat(s.floorColor, { side: THREE.DoubleSide }));
  floor.rotation.x = Math.PI / 2; floor.position.y = 0;
  floor.userData.floor = true;
  g.add(floor);
  // walls: one-sided panels facing inward, so you can always see inside from outside (like a model)
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
    const len = Math.hypot(x2 - x1, y2 - y1);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(len, s.wallH), mat(s.wallColor, { side: THREE.FrontSide }));
    wall.position.set((x1 + x2) / 2, s.wallH / 2, (y1 + y2) / 2);
    wall.rotation.y = -Math.atan2(y2 - y1, x2 - x1); // front side faces into the room
    if (s.edges) edges(wall, '#B8BDC6');
    g.add(wall);
    // skirting line
    const sk = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.12), mat('#5B6170'));
    sk.position.copy(wall.position); sk.position.y = 0.06; sk.rotation.copy(wall.rotation); sk.translateZ(0.005);
    g.add(sk);
  }
  if (s.ceiling) {
    const ceil = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat('#F7F6F3'));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = s.wallH; // faces down: seen from inside, invisible from above
    g.add(ceil);
  }
  // stage deck with black skirt, steps both sides, drape behind
  const st = stageRect(v);
  if (st) {
    const deck = edges(box(st.w, s.stageH, st.h, s.stageColor), '#55595F');
    deck.position.set(st.x + st.w / 2, s.stageH / 2, st.y + st.h / 2);
    g.add(deck);
    const skirt = new THREE.Mesh(new THREE.PlaneGeometry(st.w, s.stageH), mat('#0F1012'));
    skirt.position.set(st.x + st.w / 2, s.stageH / 2, st.y + st.h + 0.01);
    g.add(skirt);
    const steps = Math.max(2, Math.round(s.stageH / 0.2));
    [st.x - 0.75, st.x + st.w + 0.75].forEach((sx) => {
      for (let i = 0; i < steps - 1; i++) {
        const h = (s.stageH * (i + 1)) / steps;
        const step = box(1.2, h, 0.3, '#3A3D44');
        step.position.set(sx, h / 2, st.y + st.h - 0.3 - i * 0.3);
        g.add(step);
      }
    });
    const drape = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(v.width, st.w + 4), s.wallH - 0.2), mat(s.drapeColor));
    drape.position.set(st.x + st.w / 2, (s.wallH - 0.2) / 2, 0.05);
    g.add(drape);
    // drape folds
    for (let x = st.x - 2; x < st.x + st.w + 2; x += 0.5) {
      const fold = new THREE.Mesh(new THREE.PlaneGeometry(0.04, s.wallH - 0.2), mat('#0A0A0C'));
      fold.position.set(x, (s.wallH - 0.2) / 2, 0.06);
      g.add(fold);
    }
  }
  // building items
  for (const it of project.items) {
    const b = itemBox(it);
    let o = null;
    switch (it.type) {
      case 'pillar': o = edges(box(b.w, s.wallH, b.h, '#D8D4CC')); o.position.set(it.x, s.wallH / 2, it.y); break;
      case 'riser': o = edges(box(b.w, 0.4, b.h, '#3A3D44')); o.position.set(it.x, 0.2, it.y); break;
      case 'door': { o = box(Math.max(b.w, 1.2), 2.2, 0.08, '#6B4F3A'); o.position.set(it.x, 1.1, it.y); o.rotation.y = -((it.rot || 0) * Math.PI) / 180; break; }
      case 'console': case 'foyer': { o = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.h), mat(it.type === 'console' ? '#3B4A63' : '#C9B98F')); o.rotation.x = -Math.PI / 2; o.position.set(it.x, 0.01, it.y); break; }
      case 'power13': case 'power3p': o = box(0.3, 0.3, 0.15, it.type === 'power3p' ? '#C4320A' : '#F2F2F2'); o.position.set(it.x, 0.4, it.y); break;
      case 'smoke': o = cyl(0.12, 0.12, 0.05, '#FFFFFF'); o.position.set(it.x, s.wallH - 0.03, it.y); break;
      default: break;
    }
    if (o) g.add(tag(o, 'item', it.id));
  }
}

// ---------- Seating, tables and people (instanced = fast) ----------
export function buildSeating(g, project, seating, s) {
  disposeGroup(g);
  if (!seating || !seating.units.length) return;
  const size = seating.size, depth = seating.depth || size;
  const chairs = [], tops = [], people = [];
  const fill = project.info.pax ? Math.min(1, project.info.pax / Math.max(1, seating.units.length * seating.seatsEach)) : 0.8;
  let seatNo = 0;
  const seat = (x, z, rot) => { chairs.push([x, z, rot]); seatNo += 1; if (s.people && ((seatNo * 7) % 10) / 10 < fill) people.push([x, z, rot]); };
  seating.units.forEach((u) => {
    if (seating.kind === 'round' || seating.kind === 'high') {
      tops.push([u.x, u.y, size / 2, seating.kind === 'high' ? 1.1 : 0.76, 'round']);
      if (seating.kind === 'round') {
        const n = seating.seatsEach, R = size / 2 + 0.35;
        for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; seat(u.x + Math.cos(a) * R, u.y + Math.sin(a) * R, -a - Math.PI / 2); }
      } else if (s.people) { for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; people.push([u.x + Math.cos(a) * 0.55, u.y + Math.sin(a) * 0.55, -a - Math.PI / 2, true]); } }
    } else if (seating.kind === 'chair') {
      seat(u.x, u.y, Math.PI);
    } else {
      tops.push([u.x, u.y, size, 0.76, 'rect', depth]);
      const n = seating.seatsEach;
      for (let i = 0; i < n; i++) seat(u.x - size / 2 + (size / n) * (i + 0.5), u.y + depth / 2 + 0.3, Math.PI);
    }
  });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  const place = (mesh, list, y, fn) => { list.forEach((p, i) => { e.set(0, p[2] || 0, 0); q.setFromEuler(e); m4.compose(new THREE.Vector3(p[0], y, p[1]), q, fn ? fn(p) : one); mesh.setMatrixAt(i, m4); }); mesh.instanceMatrix.needsUpdate = true; g.add(mesh); };
  // chairs: seat + back in one geometry
  const chairGeo = new THREE.BoxGeometry(0.45, 0.06, 0.45); chairGeo.translate(0, 0.45, 0);
  const backGeo = new THREE.BoxGeometry(0.45, 0.5, 0.05); backGeo.translate(0, 0.72, -0.2);
  const legsGeo = new THREE.BoxGeometry(0.4, 0.42, 0.4); legsGeo.translate(0, 0.21, 0);
  place(new THREE.InstancedMesh(chairGeo, mat('#C9A55B'), chairs.length), chairs, 0);
  place(new THREE.InstancedMesh(backGeo, mat('#C9A55B'), chairs.length), chairs, 0);
  place(new THREE.InstancedMesh(legsGeo, mat('#8C8F96', { transparent: true, opacity: 0.35 }), chairs.length), chairs, 0);
  // tables with white cloth
  const roundT = tops.filter((t) => t[4] === 'round'), rectT = tops.filter((t) => t[4] === 'rect');
  if (roundT.length) {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 28); geo.translate(0, -0.5, 0);
    const mesh = new THREE.InstancedMesh(geo, mat('#F4F3EF'), roundT.length);
    roundT.forEach((t, i) => { m4.compose(new THREE.Vector3(t[0], t[3], t[1]), new THREE.Quaternion(), new THREE.Vector3(t[2], t[3], t[2])); mesh.setMatrixAt(i, m4); });
    g.add(mesh);
  }
  if (rectT.length) {
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, -0.5, 0);
    const mesh = new THREE.InstancedMesh(geo, mat('#F4F3EF'), rectT.length);
    rectT.forEach((t, i) => { m4.compose(new THREE.Vector3(t[0], t[3], t[1]), new THREE.Quaternion(), new THREE.Vector3(t[2], t[3], t[5])); mesh.setMatrixAt(i, m4); });
    g.add(mesh);
  }
  // simple people (body + head), seated or standing
  if (people.length) {
    const body = new THREE.CylinderGeometry(0.17, 0.2, 0.62, 10); body.translate(0, 0.78, 0.04);
    const head = new THREE.SphereGeometry(0.11, 12, 8); head.translate(0, 1.22, 0.04);
    const colors = ['#2F3A4F', '#5A3E36', '#1F4E5A', '#6B5B3E', '#3E3550'];
    const bm = new THREE.InstancedMesh(body, mat('#FFFFFF'), people.length);
    const hm = new THREE.InstancedMesh(head, mat('#C99D7E'), people.length);
    people.forEach((p, i) => {
      e.set(0, p[2] || 0, 0); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(p[0], p[3] ? 0.45 : 0, p[1]), q, one);
      bm.setMatrixAt(i, m4); hm.setMatrixAt(i, m4); bm.setColorAt(i, new THREE.Color(colors[i % colors.length]));
    });
    g.add(bm); g.add(hm);
  }
}

// ---------- Lighting: trusses and fixtures ----------
const BODY_COLOR = '#1E2026';
function fixtureModel(f) {
  const o = new THREE.Group();
  const type = f.type || '';
  const accent = TYPE_COLOR[type] || '#1F5FD6';
  if (type === 'LED Bar') {
    const len = (f.lib && f.lib.optics && f.lib.optics.length) || 1;
    const bar = box(len, 0.12, 0.14, BODY_COLOR); bar.position.y = -0.18; o.add(bar);
    const cells = (f.lib && f.lib.optics && f.lib.optics.cells) || (f.lib && f.lib.optics && f.lib.optics.style === 'strip' ? 0 : 12);
    if (cells) for (let i = 0; i < cells; i++) { const c = box(len / cells - 0.02, 0.02, 0.1, accent); c.position.set(-len / 2 + (len / cells) * (i + 0.5), -0.25, 0); o.add(c); }
    else { const fr = box(len - 0.04, 0.02, 0.1, '#EDEFF2'); fr.position.y = -0.25; o.add(fr); }
    const base = box(len * 0.8, 0.08, 0.2, BODY_COLOR); base.position.y = -0.05; o.add(base);
    return o;
  }
  if (type.startsWith('Moving Head')) {
    const base = box(0.36, 0.14, 0.28, BODY_COLOR); base.position.y = -0.07; o.add(base);
    [-0.15, 0.15].forEach((x) => { const arm = box(0.05, 0.3, 0.14, BODY_COLOR); arm.position.set(x, -0.28, 0); o.add(arm); });
    const head = cyl(0.13, 0.11, 0.34, BODY_COLOR, 16); head.position.y = -0.48; o.add(head);
    const lens = cyl(0.11, 0.11, 0.02, accent, 16, { emissive: accent, emissiveIntensity: 0.6 }); lens.position.y = -0.66; o.add(lens);
    return o;
  }
  const can = cyl(0.12, 0.14, 0.3, BODY_COLOR, 14); can.position.y = -0.2; o.add(can);
  const lens = cyl(0.11, 0.11, 0.02, accent, 14, { emissive: accent, emissiveIntensity: 0.6 }); lens.position.y = -0.36; o.add(lens);
  return o;
}

export function buildLx(g, project, fixtures, s) {
  disposeGroup(g);
  const lx = project.lx;
  for (const t of lx.trusses) {
    const trim = Number(t.trim) || 6;
    const T = new THREE.Group();
    const len = t.len, sz = 0.29;
    const along = t.dir === 'h';
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => {
      const chord = cyl(0.024, 0.024, len, '#C7CCD3', 8, { metalness: 0.6, roughness: 0.35 });
      chord.rotation.z = Math.PI / 2; chord.position.set(len / 2, (a * sz) / 2, (b * sz) / 2); T.add(chord);
    });
    // lacing (zig-zag) as one set of lines
    const pts = [], hs = sz / 2;
    for (let x = 0; x < len - 1e-6; x += 0.5) {
      const x2 = Math.min(len, x + 0.5);
      [[-hs, -hs, -hs, hs], [hs, -hs, hs, hs], [-hs, -hs, hs, -hs], [-hs, hs, hs, hs]].forEach(([y1, z1, y2, z2]) => { pts.push(new THREE.Vector3(x, y1, z1), new THREE.Vector3(x2, y2, z2)); });
    }
    T.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#9AA1AA' })));
    T.position.set(t.x, trim, t.y);
    if (!along) T.rotation.y = -Math.PI / 2;
    tag(T, 'truss', t.id);
    g.add(compact(T));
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
    tag(m, 'fixture', f.key);
    g.add(compact(m));
  }
}

// ---------- SHOW LIGHT in 3D: haze beams + floor spots ----------
const goboTex = {};
function goboTexture(kind) {
  if (goboTex[kind]) return goboTex[kind];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const grad = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.7, 'rgba(255,255,255,0.85)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = grad; x.fillRect(0, 0, 128, 128);
  x.globalCompositeOperation = 'destination-in';
  x.fillStyle = '#fff';
  if (kind === 'dots') { [[64, 64], [64, 28], [64, 100], [33, 46], [95, 46], [33, 82], [95, 82]].forEach(([a, b]) => { x.beginPath(); x.arc(a, b, 11, 0, Math.PI * 2); x.fill(); }); }
  else if (kind === 'stripes') { for (let i = 0; i < 5; i++) x.fillRect(4 + i * 26, 0, 14, 128); }
  else if (kind === 'breakup') { x.beginPath(); x.ellipse(50, 50, 30, 18, 0.5, 0, Math.PI * 2); x.ellipse(86, 84, 26, 16, -0.4, 0, Math.PI * 2); x.ellipse(40, 92, 14, 10, 0.2, 0, Math.PI * 2); x.ellipse(92, 38, 12, 9, 0, 0, Math.PI * 2); x.fill(); }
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
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  m.userData.own = true;
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.copy(from).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.clone().normalize().negate());
  return mesh;
}
// Beams are kept in a pool and only moved / recoloured on every animation frame (no rebuilding).
const CONE = new THREE.ConeGeometry(1, 1, 20, 1, true); CONE.userData.shared = true;      // tip at +0.5 y
const SPOT = new THREE.PlaneGeometry(1, 1); SPOT.userData.shared = true;
const BALL = new THREE.SphereGeometry(0.14, 12, 8); BALL.userData.shared = true;
const glow = () => { const m = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); m.userData.own = true; return m; };
export function buildBeams(g, project, fixtures, s, t, quality = 'best') {
  const pool = g.userData.pool || (g.userData.pool = { cones: [], spots: [], balls: [], extra: [] });
  pool.extra.forEach((m) => { g.remove(m); m.geometry.dispose(); m.material.dispose(); });
  pool.extra = [];
  let ci = 0, si = 0, bi = 0;
  const take = (list, make) => (i) => { let m = list[i]; if (!m) { m = make(); list.push(m); g.add(m); } m.visible = true; return m; };
  const cone = take(pool.cones, () => new THREE.Mesh(CONE, glow()));
  const spot = take(pool.spots, () => { const m = new THREE.Mesh(SPOT, glow()); m.material.side = THREE.FrontSide; m.rotation.order = 'YXZ'; return m; });
  const ball = take(pool.balls, () => new THREE.Mesh(BALL, new THREE.MeshBasicMaterial()));
  const show = { ...emptyShow(), ...(project.lx.show || {}) };
  const list = fixtures.filter(isLit).map((f) => ({ f, ...beamOf(f, show.state, project.venue) }));
  const n = list.length || 1;
  const c = { x: list.reduce((a, b) => a + b.ax, 0) / n, y: list.reduce((a, b) => a + b.ay, 0) / n };
  const haze = Math.max(0, Math.min(1, Number(s.haze)));
  const dir = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3();
  list.forEach((b, i) => {
    const m = t !== null && t !== undefined ? moveAim(show.move || {}, t, i, list.length, { x: b.ax, y: b.ay }, c) : { x: b.ax, y: b.ay };
    const h = hangHeight(b.f, project.lx.trusses);
    const onFloor = h < 1;
    const srcY = onFloor ? floorAt(project, s, b.f.placed.x, b.f.placed.y) + 0.75 : h - 0.82;
    const drawn = beamShapes({ ...b, fx: b.f.placed.x, fy: b.f.placed.y, mx: m.x, my: m.y }, b.f, t || 0, Math.max(0.5, srcY));
    const a = Math.max(0, Math.min(1, b.intensity / 100));
    drawn.shapes.forEach((sh) => {
      if (sh.kind === 'cone') {
        if (haze <= 0 || (quality === 'smooth' && sh.faint)) return;
        from.set(sh.x0, srcY, sh.y0); to.set(sh.x1, floorAt(project, s, sh.x1, sh.y1) + 0.02, sh.y1);
        dir.subVectors(from, to); const len = dir.length() || 0.001;
        const mesh = cone(ci++);
        mesh.position.copy(to).addScaledVector(dir, 0.5);
        mesh.scale.set(sh.r, len, sh.r);
        mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
        mesh.material.color.set(b.color);
        mesh.material.opacity = (sh.faint ? 0.12 : sh.hard ? 0.3 : 0.2) * a * haze;
      } else if (sh.kind === 'spot') {
        const mesh = spot(si++);
        mesh.position.set(sh.x, floorAt(project, s, sh.x, sh.y) + 0.02, sh.y);
        mesh.rotation.set(-Math.PI / 2, 0, 0); mesh.rotateZ(sh.rot || 0);
        mesh.scale.set(sh.r * 2.1, sh.r * 2.1, 1);
        mesh.material.map = goboTexture(sh.gobo || 'open'); mesh.material.needsUpdate = mesh.material.userData.lastMap !== mesh.material.map; mesh.material.userData.lastMap = mesh.material.map;
        mesh.material.color.set(b.color);
        mesh.material.opacity = (sh.soft ? 0.55 : 0.85) * a;
      } else if (sh.kind === 'strip') {
        const shape = new THREE.Shape(sh.pts.map((q) => new THREE.Vector2(q.x, q.y)));
        const m3 = glow(); m3.color.set(b.color); m3.opacity = 0.45 * a;
        const plate = new THREE.Mesh(new THREE.ShapeGeometry(shape), m3);
        plate.rotation.x = Math.PI / 2; plate.position.y = floorAt(project, s, sh.x1, sh.y1) + 0.02;
        g.add(plate); pool.extra.push(plate);
      }
    });
    const hb = ball(bi++);
    hb.material.color.set(b.color);
    hb.position.set(b.ax, floorAt(project, s, b.ax, b.ay) + 0.15, b.ay);
    hb.userData.pick = { kind: 'aim', id: b.f.key };
  });
  for (let i = ci; i < pool.cones.length; i++) pool.cones[i].visible = false;
  for (let i = si; i < pool.spots.length; i++) pool.spots[i].visible = false;
  for (let i = bi; i < pool.balls.length; i++) { pool.balls[i].visible = false; pool.balls[i].userData.pick = null; }
}
export function hideBeams(g) {
  const pool = g.userData.pool; if (!pool) return;
  [...pool.cones, ...pool.spots, ...pool.balls].forEach((m) => { m.visible = false; });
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
    } else if (it.kind === 'console') {
      const desk = edges(box(1.6, 0.85, 0.8, '#2B2D33')); desk.position.y = 0.43; o.add(desk);
      const top = box(1.5, 0.12, 0.7, '#3B4A63'); top.position.set(0, 0.92, 0); top.rotation.x = -0.2; o.add(top);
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
  for (const cb of project.sound.cables) {
    const pts = cb.points.map((p) => new THREE.Vector3(p.x, floorAt(project, s, p.x, p.y) + 0.03, p.y));
    if (pts.length > 1) g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#DC6803' })));
  }
}

// ---------- LED walls and screens ----------
let contentTex = null, contentSrc = null;
function content(led) {
  if (!led.content) return null;
  if (contentSrc !== led.content) { contentSrc = led.content; contentTex = new THREE.TextureLoader().load(led.content); contentTex.colorSpace = THREE.SRGBColorSpace; }
  return contentTex;
}
export function buildLed(g, project, ledLib, s) {
  disposeGroup(g);
  const tex = content(project.led);
  for (const w of project.led.walls) {
    const sp = wallSpec(w, ledLib);
    const W = sp.widthM || 1, H = sp.heightM || 1;
    const fy = floorAt(project, s, w.x, w.y);
    const bottom = w.mount === 'flown' ? Math.max(fy + 1.5, 2) : fy;
    const o = new THREE.Group();
    const screenMat = tex ? new THREE.MeshBasicMaterial({ map: tex }) : new THREE.MeshStandardMaterial({ color: '#10131A', emissive: '#1B2340', emissiveIntensity: 0.5, roughness: 0.4 });
    screenMat.userData.own = true;
    const curve = Number(w.curve) || 0;
    if (curve > 0) {
      const th = (curve * Math.PI) / 180, R = W / th;
      const geo = new THREE.CylinderGeometry(R, R, H, 32, 1, true, Math.PI - th / 2, th);
      const face = new THREE.Mesh(geo, screenMat); face.material.side = THREE.DoubleSide;
      face.position.set(0, bottom + H / 2, R - 0.05);
      o.add(face);
    } else {
      const back = box(W, H, 0.09, '#0C0D10'); back.position.set(0, bottom + H / 2, -0.05); o.add(back);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), screenMat); face.position.set(0, bottom + H / 2, 0.001); o.add(face);
      // panel seams
      const lib = ledLib.find((l) => l.id === w.libId);
      if (lib && !tex) {
        const pw = lib.panelW / 1000, ph = lib.panelH / 1000;
        const pts = [];
        for (let x = -W / 2; x <= W / 2 + 1e-6; x += pw) pts.push(new THREE.Vector3(x, bottom, 0.004), new THREE.Vector3(x, bottom + H, 0.004));
        for (let y = 0; y <= H + 1e-6; y += ph) pts.push(new THREE.Vector3(-W / 2, bottom + y, 0.004), new THREE.Vector3(W / 2, bottom + y, 0.004));
        o.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#2A3350' })));
      }
    }
    if (w.mount !== 'flown' && bottom > fy + 0.01) { const leg = box(0.1, bottom - fy, 0.1, '#2B2D33'); leg.position.set(0, fy + (bottom - fy) / 2, -0.1); o.add(leg); }
    o.position.set(w.x, 0, w.y);
    o.rotation.y = -((w.rot || 0) * Math.PI) / 180;
    g.add(tag(o, 'wall', w.id));
  }
  for (const t of project.led.screens) {
    const W = tvWidth(t.size), H = tvHeight(t.size);
    const fy = floorAt(project, s, t.x, t.y);
    const o = new THREE.Group();
    const centre = t.mount === 'Prompter stand' ? 0.75 : t.mount === 'Wall' ? 2.0 : t.mount === 'Truss' ? 3.5 : 1.5;
    const sm = tex ? new THREE.MeshBasicMaterial({ map: tex }) : new THREE.MeshStandardMaterial({ color: '#0F1218', emissive: '#18223A', emissiveIntensity: 0.6 });
    sm.userData.own = true;
    const body = box(W + 0.04, H + 0.04, 0.06, '#121317'); body.position.y = fy + centre; o.add(body);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), sm); face.position.set(0, fy + centre, 0.031); o.add(face);
    if (t.mount === 'Prompter stand') { body.rotation.x = -0.6; face.rotation.x = -0.6; face.position.z = 0.03; }
    if (t.mount === 'Stand' || t.mount === 'Prompter stand') { const pole = cyl(0.03, 0.03, centre, '#2B2D33', 8); pole.position.y = fy + centre / 2; o.add(pole); const ft = box(0.7, 0.04, 0.5, '#2B2D33'); ft.position.y = fy + 0.02; o.add(ft); }
    o.position.set(t.x, 0, t.y);
    o.rotation.y = -((t.rot || 0) * Math.PI) / 180;
    tag(o, 'screen', t.id);
    g.add(compact(o));
  }
}

export { disposeGroup };
