// Real-looking 3D props: podium, tables, chairs, flight cases, desks, mixers, cameras, people.
// Every prop is built at the origin: centre of its footprint at (0, 0), bottom at y = 0,
// front (the side that faces the audience) towards +z. Sizes are real metres.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ---------- materials and shared shapes ----------
const mats = new Map();
/** Standard material, cached. o: r = roughness, m = metalness, e = emissive colour, ei, map, op = opacity. */
export function pm(color, o = {}) {
  const k = color + JSON.stringify(o, (key, v) => (key === 'map' ? (v && v.uuid) : v));
  if (!mats.has(k)) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.65, metalness: Math.min(0.6, o.m ?? 0), side: o.ds ? THREE.DoubleSide : THREE.FrontSide });
    if (o.e) { m.emissive = new THREE.Color(o.e); m.emissiveIntensity = o.ei ?? 1; }
    if (o.map) { m.map = o.map; if (o.e) m.emissiveMap = o.map; }
    if (o.op !== undefined) { m.transparent = true; m.opacity = o.op; m.depthWrite = o.op > 0.6; }
    mats.set(k, m);
  }
  return mats.get(k);
}
const geos = new Map();
const cache = (key, make) => { if (!geos.has(key)) { const g = make(); g.userData.shared = true; geos.set(key, g); } return geos.get(key); };
const r3 = (n) => Math.round(n * 1000) / 1000;
export const B = (w, h, d, m) => new THREE.Mesh(cache(`b${r3(w)},${r3(h)},${r3(d)}`, () => new THREE.BoxGeometry(w, h, d)), m);
export const C = (rt, rb, h, m, seg = 14) => new THREE.Mesh(cache(`c${r3(rt)},${r3(rb)},${r3(h)},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), m);
const S = (r, m, seg = 12) => new THREE.Mesh(cache(`s${r3(r)},${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.7 | 0))), m);
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

/** A rod (cylinder) from point a to point b. */
function rod(a, b, r, m, seg = 8) {
  const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), len = A.distanceTo(Bv);
  const o = C(r, r, len, m, seg);
  o.position.copy(A).add(Bv).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), Bv.clone().sub(A).normalize());
  return o;
}
/** A solid with this side profile (z, y points) pushed out along x, centred. */
function profile(pts, width, m, key) {
  const g = cache('p' + key + width, () => {
    const sh = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
    const e = new THREE.ExtrudeGeometry(sh, { depth: width, bevelEnabled: false });
    e.rotateY(-Math.PI / 2); e.translate(width / 2, 0, 0); // shape x → world z, width along x
    e.computeVertexNormals();
    return e;
  });
  return new THREE.Mesh(g, m);
}
/** A pleated cloth (skirt / drape) of length len and height h, hanging from y = h to 0, facing +z. */
function pleats(len, h, m) {
  const g = cache(`pl${r3(len)},${r3(h)}`, () => {
    const pg = new THREE.PlaneGeometry(len, h, Math.max(8, Math.ceil(len * 22)), 1);
    const p = pg.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 28) * 0.012);
    pg.computeVertexNormals(); pg.translate(0, h / 2, 0);
    return pg;
  });
  return new THREE.Mesh(g, m);
}

// ---------- small canvas textures (screens) ----------
const texs = new Map();
function canvasTex(key, w, h, draw) {
  if (texs.has(key)) return texs.get(key);
  const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!c) return null;
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texs.set(key, t);
  return t;
}
function screenTex(kind) {
  return canvasTex('scr' + kind, 256, 160, (g, w, h) => {
    const pal = { avo: ['#0B1830', '#2E7DD7', '#F5B700'], ma: ['#101114', '#E8C547', '#5CC46A'], wing: ['#0C0E12', '#4FA3F7', '#E05252'], m32: ['#0B1222', '#3A8DDE', '#9AD0FF'], laptop: ['#13233F', '#3D7BD9', '#FFFFFF'], multi: ['#000', '#444', '#E0E0E0'] }[kind] || ['#111', '#555', '#999'];
    g.fillStyle = pal[0]; g.fillRect(0, 0, w, h);
    if (kind === 'multi') { // 2 big + 8 small windows, like a vision mixer multiview
      const cols = ['#3B6E9E', '#7A4E2D', '#2F6B4F', '#5B3F7A', '#7A2F3F', '#2F5B7A', '#6B6B2F', '#3F3F3F'];
      g.fillStyle = '#2E7D32'; g.fillRect(2, 2, w / 2 - 4, h / 2 - 4); g.fillStyle = '#C62828'; g.fillRect(w / 2 + 2, 2, w / 2 - 4, h / 2 - 4);
      for (let i = 0; i < 8; i++) { g.fillStyle = cols[i]; g.fillRect((i % 4) * (w / 4) + 2, h / 2 + Math.floor(i / 4) * (h / 4) + 2, w / 4 - 4, h / 4 - 4); }
      return;
    }
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 3 ? pal[1] : pal[2]; g.globalAlpha = 0.85; g.fillRect(8 + i * 15, h - 20 - ((i * 37) % 70), 9, 12 + ((i * 37) % 70)); }
    g.globalAlpha = 1; g.fillStyle = pal[2]; g.fillRect(8, 8, w - 16, 14);
    g.fillStyle = pal[1]; for (let i = 0; i < 5; i++) g.fillRect(8 + i * 48, 30, 40, 22);
  });
}

// ---------- people (real heights: men 1.85 m, women 1.65 m; seated head about 1.4 m) ----------
const COL = { skin: ['#C99D7E', '#A87554', '#E2B79A', '#8A5A3C'], hair: ['#1A1410', '#3B2A1E', '#5A4030'] };
/**
 * Body parts of one person as merged shapes: { skin, top, bottom, shoes, hair, extra }.
 * sex 'M' | 'F'; pose 'stand' | 'sit'; role changes the arms (singer holds a mic, presenter holds cards).
 */
export function personGeo(sex = 'M', pose = 'stand', role = 'guest', detail = 1) {
  const key = `person${sex}${pose}${role}${detail}`;
  if (geos.has(key)) return geos.get(key);
  const H = sex === 'F' ? 1.65 : 1.85;
  const lite = detail === 2; // big crowds: far fewer triangles
  const rs = detail === 1 ? 8 : lite ? 5 : 6, cs = detail === 1 ? 3 : lite ? 1 : 2;
  const P = { skin: [], top: [], bottom: [], shoes: [], hair: [], extra: [] };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const seg = (list, a, b, r, sx = 1, sz = 1) => {
    const len = Math.max(0.001, a.distanceTo(b));
    const g = new THREE.CapsuleGeometry(r, len, cs, rs);
    g.scale(sx, 1, sz);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    list.push(g);
  };
  const ell = (list, c, rx, ry, rz) => { const g = new THREE.SphereGeometry(1, rs + 2, rs); g.scale(rx, ry, rz); g.translate(c.x, c.y, c.z); list.push(g); };
  const cone = (list, c, r0, r1, h) => { const g = new THREE.CylinderGeometry(r0, r1, h, rs + 4, 1, false); g.translate(c.x, c.y, c.z); list.push(g); };
  const F = sex === 'F';
  const sit = pose === 'sit';
  const hipY = sit ? 0.46 : 0.48 * H; // hip joint height
  const up = hipY - 0.48 * H; // how far the upper body moves down when sitting
  const y = (f) => f * H + up; // upper-body heights
  // torso, hips, neck, head
  const chestW = F ? 1.2 : 1.38, hipW = F ? 1.45 : 1.25;
  seg(P.top, V(0, y(0.6), 0), V(0, y(0.76), 0), 0.072 * H, chestW, 0.78);
  seg(P.bottom, V(0, y(0.5), 0), V(0, y(0.56), 0), 0.066 * H, hipW, 0.8);
  seg(P.skin, V(0, y(0.8), 0), V(0, y(0.86), 0.005), 0.021 * H);
  const hc = V(0, y(0.935), 0.008);
  ell(P.skin, hc, 0.05 * H, 0.066 * H, 0.058 * H);
  if (!lite) {
    ell(P.skin, V(0, hc.y - 0.004 * H, hc.z + 0.056 * H), 0.008 * H, 0.012 * H, 0.01 * H); // nose
    [-1, 1].forEach((sd) => ell(P.skin, V(sd * 0.05 * H, hc.y, hc.z - 0.004), 0.006 * H, 0.014 * H, 0.009 * H)); // ears
  }
  // hair
  ell(P.hair, V(0, hc.y + 0.012 * H, hc.z - 0.008 * H), 0.053 * H, 0.058 * H, 0.06 * H);
  if (F) ell(P.hair, V(0, hc.y - 0.05 * H, hc.z - 0.035 * H), 0.05 * H, 0.085 * H, 0.03 * H); // long hair down the back
  // shoulders and arms
  const sh = (sd) => V(sd * 0.115 * H * (F ? 0.92 : 1), y(0.805), 0);
  [-1, 1].forEach((sd) => {
    const S0 = sh(sd);
    let E, W;
    if (sit) { E = V(sd * 0.13 * H, y(0.63), 0.04 * H); W = V(sd * 0.09 * H, y(0.54), 0.2 * H); }
    else if (role === 'singer' && sd === 1) { E = V(sd * 0.14 * H, y(0.66), 0.08 * H); W = V(sd * 0.04 * H, y(0.82), 0.12 * H); }
    else if (role === 'presenter') { E = V(sd * 0.13 * H, y(0.64), 0.03 * H); W = V(sd * 0.06 * H, y(0.6), 0.16 * H); }
    else if (role === 'keynote' && sd === 1) { E = V(sd * 0.15 * H, y(0.64), 0.04 * H); W = V(sd * 0.17 * H, y(0.66), 0.19 * H); }
    else if (role === 'operator') { E = V(sd * 0.13 * H, y(0.64), 0.06 * H); W = V(sd * 0.12 * H, y(0.62), 0.24 * H); }
    else { E = V(sd * 0.135 * H, y(0.63), -0.005 * H); W = V(sd * 0.13 * H, y(0.47), 0.02 * H); }
    seg(P.top, S0, E, 0.025 * H);
    seg(P.top, E, E.clone().lerp(W, 0.82), 0.021 * H); // sleeve
    seg(P.skin, E.clone().lerp(W, 0.8), W, 0.016 * H);
    const hd = W.clone().add(W.clone().sub(E).normalize().multiplyScalar(0.045 * H));
    if (!lite) ell(P.skin, hd, 0.02 * H, 0.032 * H, 0.014 * H);
    if (role === 'singer' && sd === 1) { const mt = hd.clone().add(V(-0.02 * H, 0.05 * H, 0.02 * H)); P.extra.push(new THREE.CylinderGeometry(0.014, 0.011, 0.2, 10).rotateX(0.5).translate(mt.x, mt.y - 0.03, mt.z)); P.extra.push(new THREE.SphereGeometry(0.026, 10, 8).translate(mt.x, mt.y + 0.07, mt.z + 0.05)); }
  });
  if (role === 'presenter') P.extra.push(new THREE.BoxGeometry(0.1, 0.15, 0.006).rotateX(-0.5).translate(0, y(0.6), 0.2 * H)); // cue cards
  if (role === 'keynote') P.extra.push(new THREE.CylinderGeometry(0.003, 0.003, 0.12, 4).rotateZ(1.3).translate(0.04 * H, hc.y - 0.03 * H, hc.z + 0.045 * H)); // headset mic boom
  // legs
  [-1, 1].forEach((sd) => {
    const hip = V(sd * 0.052 * H, hipY, 0);
    const knee = sit ? V(sd * 0.06 * H, hipY + 0.01, 0.25 * H) : V(sd * 0.05 * H, 0.285 * H, 0.004 * H);
    const ank = sit ? V(sd * 0.065 * H, 0.05 * H, 0.27 * H) : V(sd * 0.048 * H, 0.045 * H, -0.01 * H);
    const dress = F && !sit && (role === 'presenter' || role === 'singer');
    seg(dress ? P.skin : P.bottom, hip, knee, (dress ? 0.026 : 0.036) * H);
    seg(dress || (F && sit) ? P.skin : P.bottom, knee, ank, (F ? 0.022 : 0.026) * H);
    const toe = ank.clone().add(V(0, -0.02 * H, 0.1 * H));
    seg(P.shoes, V(ank.x, 0.025 * H, ank.z - 0.02 * H), V(toe.x, 0.022 * H, toe.z), 0.022 * H, 1.1, 0.9);
  });
  if (F && !sit && (role === 'presenter' || role === 'singer')) { // dress: knee length, or a floor-length gown for the singer
    const long = role === 'singer', h = long ? y(0.52) - 0.02 : y(0.52) - 0.27 * H;
    cone(P.bottom, V(0, (long ? 0.02 : 0.27 * H) + h / 2, 0), 0.085 * H, long ? 0.2 * H : 0.14 * H, h);
  }
  if (F && sit) cone(P.bottom, V(0, hipY + 0.03, 0.1 * H), 0.09 * H, 0.12 * H, 0.08); // skirt over the lap
  const out = {};
  Object.entries(P).forEach(([k, list]) => {
    if (!list.length) return;
    const plain = list.map((g) => (g.index ? g.toNonIndexed() : g));
    plain.forEach((g) => { ['uv', 'uv1', 'uv2'].forEach((a) => g.getAttribute(a) && g.deleteAttribute(a)); });
    out[k] = mergeGeometries(plain, false);
    out[k].userData.shared = true;
    list.forEach((g) => g.dispose()); plain.forEach((g) => g.dispose());
  });
  geos.set(key, out);
  return out;
}
const ROLE_COL = {
  presenter: { M: ['#1E2533', '#1E2533'], F: ['#B4235A', '#B4235A'] },
  singer: { M: ['#121214', '#121214'], F: ['#C9A227', '#C9A227'] },
  keynote: { M: ['#24324F', '#3A3F47'], F: ['#F1EDE6', '#2B2F38'] },
  guest: { M: ['#4A5A6E', '#2B2F38'], F: ['#5B7F6E', '#2F3A4F'] },
  operator: { M: ['#111214', '#111214'], F: ['#111214', '#111214'] },
};
/** One person as a group of meshes. */
export function personModel(sex, pose, role, seed = 0) {
  const g = personGeo(sex, pose, role);
  const [top, bottom] = (ROLE_COL[role] || ROLE_COL.guest)[sex === 'F' ? 'F' : 'M'];
  const o = new THREE.Group();
  const add = (k, m) => { if (g[k]) o.add(new THREE.Mesh(g[k], m)); };
  add('skin', pm(COL.skin[seed % COL.skin.length], { r: 0.55 }));
  add('top', pm(top, { r: 0.8 }));
  add('bottom', pm(bottom, { r: 0.8 }));
  add('shoes', pm('#141414', { r: 0.35 }));
  add('hair', pm(COL.hair[seed % COL.hair.length], { r: 0.7 }));
  add('extra', pm('#2B2D33', { r: 0.3, m: 0.6 }));
  return o;
}

// ---------- furniture ----------
function chair(kind) {
  const o = new THREE.Group();
  const gold = kind === 'banquet';
  const frame = gold ? pm('#C9A55B', { r: 0.35, m: 0.7 }) : pm('#1A1B1F', { r: 0.5, m: 0.4 });
  const pad = gold ? pm('#7A1F2B', { r: 0.9 }) : pm('#24262B', { r: 0.85 });
  [[-0.19, -0.2], [0.19, -0.2], [-0.19, 0.2], [0.19, 0.2]].forEach(([x, z]) => o.add(rod([x, 0, z], [x * 0.95, 0.44, z * 0.95], 0.013, frame)));
  o.add(at(B(0.44, 0.06, 0.44, pad), 0, 0.47, 0));
  o.add(rod([-0.19, 0.44, -0.2], [-0.2, 0.92, -0.24], 0.012, frame)); o.add(rod([0.19, 0.44, -0.2], [0.2, 0.92, -0.24], 0.012, frame));
  if (gold) { for (let i = 0; i < 4; i++) o.add(rod([-0.15 + i * 0.1, 0.6, -0.215], [-0.15 + i * 0.1, 0.88, -0.235], 0.007, frame)); o.add(at(B(0.42, 0.04, 0.03, frame), 0, 0.91, -0.24)); }
  else { const back = B(0.42, 0.3, 0.04, pad); back.position.set(0, 0.74, -0.225); back.rotation.x = -0.08; o.add(back); }
  return o;
}
function table(it, w, d, h, skirt) {
  const o = new THREE.Group();
  const steel = pm('#9AA1AB', { r: 0.4, m: 0.8 });
  const cloth = skirt !== 'none';
  const topM = cloth ? pm(skirt === 'black' ? '#141518' : '#F4F3EF', { r: 0.95 }) : pm('#D9D2C5', { r: 0.5 });
  o.add(at(B(w, 0.03, d, topM), 0, h - 0.015, 0));
  // folding legs at each end, with a cross bar
  [-1, 1].forEach((sd) => {
    const x = sd * (w / 2 - 0.12);
    o.add(rod([x, 0, -d / 2 + 0.06], [x, h - 0.03, -d / 2 + 0.06], 0.012, steel));
    o.add(rod([x, 0, d / 2 - 0.06], [x, h - 0.03, d / 2 - 0.06], 0.012, steel));
    o.add(rod([x, 0.12, -d / 2 + 0.06], [x, 0.12, d / 2 - 0.06], 0.009, steel));
  });
  if (cloth) { // skirting on the front and both ends (the back stays open for the people sitting there)
    const sm = pm(skirt === 'black' ? '#141518' : '#F4F3EF', { r: 0.95, ds: true });
    const hh = h - 0.03;
    o.add(at(pleats(w, hh, sm), 0, 0.02, d / 2 + 0.01));
    [-1, 1].forEach((sd) => { const p = pleats(d, hh, sm); p.position.set(sd * (w / 2 + 0.01), 0.02, 0); p.rotation.y = (sd * Math.PI) / 2; o.add(p); });
  }
  return o;
}
// ---------- backline ----------
const DRUM_COL = { red: '#9B1C1C', black: '#141518', wood: '#8A5A33', white: '#EDEBE6' };
function drum(r, d, shell, head = pm('#F2EFE6', { r: 0.6 })) { // a drum standing up (axis y)
  const g = new THREE.Group();
  g.add(C(r, r, d, shell, 24));
  g.add(at(C(r * 0.98, r * 0.98, 0.004, head, 24), 0, d / 2 + 0.002, 0));
  g.add(at(C(r * 1.02, r * 1.02, 0.012, pm('#C7CCD3', { r: 0.25, m: 0.35 }), 24), 0, d / 2 - 0.004, 0)); // hoop
  return g;
}
function cymbal(x, y, z, r, standM, tilt = 0.12) {
  const g = new THREE.Group();
  g.add(rod([x, 0, z], [x, y, z], 0.011, standM));
  [0, 2.1, 4.2].forEach((a) => g.add(rod([x, 0.25, z], [x + Math.cos(a) * 0.22, 0, z + Math.sin(a) * 0.22], 0.008, standM)));
  const c = new THREE.Mesh(cache(`cym${r}`, () => new THREE.CylinderGeometry(r * 0.15, r, 0.012, 28)), pm('#C9A23A', { r: 0.25, m: 0.35 }));
  c.position.set(x, y + 0.01, z); c.rotation.x = tilt; g.add(c);
  return g;
}
function drumKit(finish) {
  const o = new THREE.Group(), shell = pm(DRUM_COL[finish] || DRUM_COL.red, { r: 0.3, m: finish === 'red' ? 0.2 : 0 }), steel = pm('#9AA1AB', { r: 0.35, m: 0.35 });
  const kick = drum(0.28, 0.42, shell); kick.rotation.x = Math.PI / 2; kick.position.set(0, 0.29, 0.2); o.add(kick); // bass drum faces the audience
  { const m0 = at(C(0.12, 0.12, 0.003, pm('#1A1B1F')), 0, 0.29, 0.415); m0.rotation.x = Math.PI / 2; o.add(m0); }
  [[-0.16, 0.8, 0.12, 0.17], [0.16, 0.82, 0.12, 0.19]].forEach(([x, y, z, r]) => { const t = drum(r * 0.8, 0.18, shell); t.position.set(x, y, z); t.rotation.x = -0.35; o.add(t); }); // rack toms
  const ft = drum(0.2, 0.4, shell); ft.position.set(0.55, 0.45, -0.15); o.add(ft); // floor tom
  [0, 2.1, 4.2].forEach((a) => o.add(rod([0.55 + Math.cos(a) * 0.19, 0.4, -0.15 + Math.sin(a) * 0.19], [0.55 + Math.cos(a) * 0.23, 0, -0.15 + Math.sin(a) * 0.23], 0.008, steel)));
  const sn = drum(0.18, 0.14, shell); sn.position.set(-0.3, 0.62, -0.15); sn.rotation.x = -0.12; o.add(sn); // snare
  o.add(rod([-0.3, 0, -0.15], [-0.3, 0.55, -0.15], 0.01, steel));
  o.add(cymbal(-0.62, 0.95, -0.12, 0.18, steel, 0)); o.add(at(C(0.18, 0.04, 0.012, pm('#C9A23A', { r: 0.25, m: 0.35 }), 28), -0.62, 0.935, -0.12)); // hi-hat
  o.add(cymbal(-0.55, 1.4, 0.25, 0.22, steel)); o.add(cymbal(0.62, 1.32, 0.2, 0.26, steel)); // crash, ride
  o.add(at(C(0.17, 0.17, 0.08, pm('#141518', { r: 0.8 }), 20), 0, 0.52, -0.6)); o.add(rod([0, 0, -0.6], [0, 0.48, -0.6], 0.02, steel)); // throne
  return o;
}
function amp(w, h, d, kind) {
  const o = new THREE.Group(), tolex = pm('#151517', { r: 0.85 }), grille = pm(kind === 'bass' ? '#2B2D33' : '#C8B48A', { r: 0.95 }), panel = pm('#C7CCD3', { r: 0.3, m: 0.35 });
  if (kind === 'bass') {
    o.add(at(B(w, 1.0, d, tolex), 0, 0.5, 0)); o.add(at(B(w - 0.06, 0.94, 0.01, grille), 0, 0.5, d / 2 + 0.002)); // 4x10 cab
    for (let i = 0; i < 4; i++) { const m0 = at(C(0.11, 0.11, 0.01, pm('#0B0B0C'), 18), (i % 2 ? 0.14 : -0.14), 0.27 + Math.floor(i / 2) * 0.46, d / 2 + 0.006); m0.rotation.x = Math.PI / 2; o.add(m0); }
    o.add(at(B(w, 0.22, d * 0.8, tolex), 0, 1.11, 0)); o.add(at(B(w - 0.06, 0.08, 0.01, panel), 0, 1.11, d * 0.4 + 0.002)); // head
  } else {
    o.add(at(B(w, h, d, tolex), 0, h / 2, 0)); o.add(at(B(w - 0.05, h * 0.66, 0.01, grille), 0, h * 0.36, d / 2 + 0.002));
    o.add(at(B(w - 0.05, h * 0.16, 0.01, panel), 0, h * 0.83, d / 2 + 0.002));
    for (let i = 0; i < 7; i++) { const m0 = at(C(0.012, 0.012, 0.02, pm('#111'), 10), -w / 2 + 0.1 + i * ((w - 0.2) / 6), h * 0.83, d / 2 + 0.012); m0.rotation.x = Math.PI / 2; o.add(m0); }
    o.add(at(B(0.16, 0.025, 0.04, pm('#1A1B1F')), 0, h + 0.012, 0)); // handle
  }
  return o;
}
function keyboardStand(tiers) {
  const o = new THREE.Group(), steel = pm('#1A1B1F', { r: 0.4, m: 0.35 });
  [-0.4, 0.4].forEach((x) => { o.add(rod([x - 0.18, 0, -0.18], [x + 0.18, 0.78, 0.12], 0.016, steel)); o.add(rod([x - 0.18, 0, 0.18], [x + 0.18, 0.78, -0.12], 0.016, steel)); });
  const kb = (y, z) => {
    o.add(at(B(1.3, 0.1, 0.34, pm('#20232A', { r: 0.4 })), 0, y, z));
    o.add(at(B(1.2, 0.025, 0.15, pm('#F4F3EF', { r: 0.4 })), 0, y + 0.055, z + 0.08)); // white keys
    for (let i = 0; i < 36; i++) if ([1, 3, 6, 8, 10].includes(i % 12)) o.add(at(B(0.014, 0.02, 0.09, pm('#0B0B0C')), -0.6 + (i + 0.5) * (1.2 / 36), y + 0.075, z + 0.045));
    o.add(at(B(0.3, 0.01, 0.05, pm('#2E5C8A', { e: '#2E5C8A', ei: 0.6 })), 0.2, y + 0.052, z - 0.08));
  };
  kb(0.85, 0);
  if (Number(tiers) === 2) { [-0.5, 0.5].forEach((x) => o.add(rod([x, 0.8, -0.1], [x, 1.15, -0.2], 0.014, steel))); kb(1.18, -0.18); }
  return o;
}
function micStand() {
  const o = new THREE.Group(), blk = pm('#141518', { r: 0.35, m: 0.35 });
  [0, 2.1, 4.2].forEach((a) => o.add(rod([0, 0.2, 0], [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], 0.01, blk)));
  o.add(rod([0, 0, 0], [0, 1.15, 0], 0.012, blk));
  o.add(rod([0, 1.15, 0.25], [0, 1.25, -0.45], 0.008, blk)); // boom (towards the singer)
  { const m0 = at(C(0.022, 0.016, 0.16, pm('#2B2D33', { r: 0.3, m: 0.35 }), 12), 0, 1.22, -0.5); m0.rotation.x = 1.2; o.add(m0); }
  return o;
}
function diBox() {
  const o = new THREE.Group();
  o.add(at(B(0.12, 0.05, 0.09, pm('#1F4FBF', { r: 0.5, m: 0.2 })), 0, 0.025, 0));
  [-0.025, 0.025].forEach((x) => { const m0 = at(C(0.009, 0.009, 0.015, pm("#C7CCD3", { m: 0.35 }), 8), x, 0.03, 0.05); m0.rotation.x = Math.PI / 2; o.add(m0); });
  return o;
}
function guitarOnStand() {
  const o = new THREE.Group(), blk = pm('#141518', { r: 0.4 });
  [[-0.15, 0.12], [0.15, 0.12], [0, -0.15]].forEach(([x, z]) => o.add(rod([0, 0.3, -0.05], [x, 0, z], 0.008, blk)));
  o.add(rod([0, 0, -0.08], [0, 0.75, -0.12], 0.008, blk));
  const body = new THREE.Mesh(cache('gtrbody', () => { const g = new THREE.CylinderGeometry(0.17, 0.17, 0.05, 24); g.rotateX(Math.PI / 2); return g; }), pm('#7A2E0E', { r: 0.25 }));
  body.scale.set(1, 1.25, 1); body.position.set(0, 0.35, 0.02); body.rotation.x = -0.15; o.add(body);
  { const m0 = at(C(0.12, 0.12, 0.051, pm('#7A2E0E', { r: 0.25 }), 24), 0, 0.55, -0.01); m0.rotation.x = Math.PI / 2 - 0.15; o.add(m0); }
  o.add(rod([0, 0.6, -0.02], [0, 1.05, -0.09], 0.022, pm('#3B2A1E', { r: 0.5 }))); // neck
  return o;
}
function drumRiser(it, H) {
  const o = new THREE.Group();
  o.add(at(B(it.w, 0.03, it.h, pm('#2B2D33', { r: 0.95 })), 0, H - 0.015, 0)); // carpeted top
  const sm = pm('#101114', { r: 0.95, ds: true });
  [[0, it.h / 2, 0, it.w], [0, -it.h / 2, Math.PI, it.w], [it.w / 2, 0, Math.PI / 2, it.h], [-it.w / 2, 0, -Math.PI / 2, it.h]].forEach(([x, z, ry, L]) => { const p = pleats(L, H - 0.03, sm); p.position.set(x, 0, z); p.rotation.y = ry; o.add(p); });
  return o;
}

/** A door in its frame: double doors from 1.4 m wide. Open = leaves swung 100° into the room (+z). */
function door(it, H, open) {
  const o = new THREE.Group(), W = Math.max(0.7, it.w);
  const frameM = pm('#3B2A1E', { r: 0.5 }), leafM = pm('#6B4F3A', { r: 0.45 }), brass = pm('#C9A55B', { r: 0.3, m: 0.35 });
  o.add(at(B(0.08, H + 0.08, 0.16, frameM), -W / 2 - 0.04, (H + 0.08) / 2, 0));
  o.add(at(B(0.08, H + 0.08, 0.16, frameM), W / 2 + 0.04, (H + 0.08) / 2, 0));
  o.add(at(B(W + 0.16, 0.08, 0.16, frameM), 0, H + 0.04, 0));
  const leaves = W >= 1.4 ? [[-W / 2, 1, W / 2], [W / 2, -1, W / 2]] : [[-W / 2, 1, W]];
  leaves.forEach(([hx, sd, lw]) => {
    const hinge = new THREE.Group(); hinge.position.set(hx, 0, 0);
    hinge.rotation.y = open ? -sd * (100 * Math.PI) / 180 : 0;
    const leaf = B(lw - 0.01, H - 0.01, 0.045, leafM); leaf.position.set((sd * lw) / 2, H / 2, 0); hinge.add(leaf);
    [0.35, 0.65].forEach((f) => hinge.add(at(B(lw * 0.7, H * 0.22, 0.05, pm('#5A4030', { r: 0.5 })), (sd * lw) / 2, H * f + 0.2, 0))); // panels
    hinge.add(at(B(0.025, 0.3, 0.07, brass), sd * (lw - 0.08), 1.05, 0)); // push bar / handle
    o.add(hinge);
  });
  return o;
}
function lectern(finish) {
  const o = new THREE.Group();
  const body = { wood: pm('#4A3424', { r: 0.45 }), white: pm('#EDEBE6', { r: 0.4 }), black: pm('#1A1B1F', { r: 0.35 }), acrylic: pm('#CFE3F0', { r: 0.05, op: 0.35 }) }[finish] || pm('#4A3424', { r: 0.45 });
  const trim = finish === 'acrylic' ? pm('#9AA1AB', { r: 0.3, m: 0.8 }) : pm('#1A1B1F', { r: 0.4 });
  // side profile: front (audience, +z) taller, top slopes down to the speaker's side
  o.add(profile([[-0.22, 0.06], [0.22, 0.06], [0.25, 1.12], [-0.25, 1.04]], 0.6, body, 'lect' + finish));
  o.add(at(B(0.7, 0.06, 0.56, trim), 0, 0.03, 0)); // plinth
  const lip = B(0.68, 0.035, 0.58, body); lip.position.set(0, 1.09, 0); lip.rotation.x = 0.16; o.add(lip);
  o.add(at(B(0.42, 0.42, 0.01, finish === 'white' ? pm('#C9CED6') : pm('#B8923A', { r: 0.3, m: 0.6 })), 0, 0.68, 0.24)); // logo plate
  // gooseneck mic: from the top edge, curving up and back towards the speaker
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0.1, 1.08, -0.18), new THREE.Vector3(0.1, 1.22, -0.2), new THREE.Vector3(0.08, 1.33, -0.28), new THREE.Vector3(0.06, 1.35, -0.36)]);
  const tube = new THREE.Mesh(cache('gooseneck', () => new THREE.TubeGeometry(curve, 24, 0.006, 6)), pm('#111214', { r: 0.4, m: 0.6 }));
  o.add(tube);
  const cap = C(0.011, 0.009, 0.08, pm('#1C1D20', { r: 0.4, m: 0.5 })); cap.position.set(0.055, 1.335, -0.39); cap.rotation.x = 1.9; o.add(cap);
  o.add(at(C(0.012, 0.012, 0.008, pm('#FF2A2A', { e: '#FF2A2A', ei: 1.5 })), 0.1, 1.085, -0.18)); // red "on" ring
  return o;
}
function flightCase(it, H) {
  const o = new THREE.Group(); const w = it.w, d = it.h;
  const lam = pm('#17181B', { r: 0.55 }), alu = pm('#D5DAE0', { r: 0.35, m: 0.3 }), chrome = pm('#F2F4F7', { r: 0.2, m: 0.3 }), rubber = pm('#111', { r: 0.9 });
  const wh = 0.12, bh = Math.max(0.2, H - wh), y0 = wh + bh / 2;
  o.add(at(B(w, bh, d, lam), 0, y0, 0));
  const e = 0.025; // aluminium angle on every edge
  [-1, 1].forEach((a) => [-1, 1].forEach((b) => {
    o.add(at(B(w, e, e, alu), 0, y0 + (a * bh) / 2, (b * d) / 2));
    o.add(at(B(e, e, d, alu), (a * w) / 2, y0 + (b * bh) / 2, 0));
    o.add(at(B(e, bh, e, alu), (a * w) / 2, y0, (b * d) / 2));
    o.add(at(B(w, e * 0.8, e * 0.8, alu), 0, y0 + bh / 2 - 0.12, (b * d) / 2)); // lid line
    [-1, 1].forEach((c) => o.add(at(S(0.024, chrome, 10), (a * w) / 2, y0 + (c * bh) / 2, (b * d) / 2))); // ball corners
  }));
  [-1, 1].forEach((b) => [-0.3, 0.3].forEach((f) => o.add(at(B(0.07, 0.06, 0.02, chrome), f * w, y0 + bh / 2 - 0.12, (b * (d + 0.02)) / 2)))); // butterfly latches
  [-1, 1].forEach((a) => o.add(at(B(0.012, 0.08, 0.2, pm('#0B0B0C')), (a * (w + 0.01)) / 2, y0 + 0.05, 0))); // recessed handles
  [-1, 1].forEach((a) => [-1, 1].forEach((b) => { // castors
    const x = a * (w / 2 - 0.08), z = b * (d / 2 - 0.08);
    o.add(at(B(0.09, 0.015, 0.09, alu), x, wh - 0.008, z));
    o.add(at(B(0.05, 0.05, 0.04, alu), x, wh - 0.04, z));
    const wl = C(0.045, 0.045, 0.035, rubber, 14); wl.rotation.z = Math.PI / 2; wl.position.set(x, 0.045, z); o.add(wl);
  }));
  return o;
}
/** A desk-top unit: wedge body, faders at the front, screen(s) at the back. */
function deskUnit(w, d, hf, hb, body, kind) {
  const o = new THREE.Group();
  o.add(profile([[-d / 2, 0], [d / 2, 0], [d / 2, hf], [-d / 2 + 0.08, hb], [-d / 2, hb]], w, body, `desk${w}${d}${hf}${hb}${kind}`));
  const slope = Math.atan2(hb - hf, d - 0.08);
  const panel = new THREE.Group(); panel.position.set(0, (hf + hb) / 2 + 0.004, 0.04); panel.rotation.x = slope; o.add(panel);
  const cap = pm('#D9DCE0', { r: 0.4 }), knob = pm('#2B2D33', { r: 0.4 }), led = pm('#3A8DDE', { e: '#3A8DDE', ei: 0.8 });
  const nf = Math.max(8, Math.round(w / 0.045)), span = w - 0.1;
  for (let i = 0; i < nf; i++) {
    const x = -span / 2 + (span * (i + 0.5)) / nf;
    panel.add(at(B(0.006, 0.002, 0.1, pm('#050505')), x, 0, d * 0.3));
    panel.add(at(B(0.018, 0.012, 0.03, cap), x, 0.007, d * 0.3 - 0.02 + ((i * 13) % 5) * 0.012));
    panel.add(at(C(0.008, 0.008, 0.014, knob, 8), x, 0.007, d * 0.05));
    if (i % 2) panel.add(at(B(0.012, 0.003, 0.008, led), x, 0.002, d * 0.14));
  }
  return { o, panel, slope };
}
function screen(w, h, tex) {
  const g = new THREE.Group();
  g.add(at(B(w + 0.02, h + 0.02, 0.025, pm('#0E0F12', { r: 0.4 })), 0, 0, -0.013));
  const face = new THREE.Mesh(cache(`plane${r3(w)},${r3(h)}`, () => new THREE.PlaneGeometry(w, h)), pm('#FFFFFF', { map: tex, e: '#FFFFFF', ei: 0.9, r: 0.3 }));
  g.add(face);
  return g;
}
export function lightingDesk(model) {
  const body = pm(model.startsWith('ma') ? '#2A2B2E' : '#1D2230', { r: 0.5 });
  const dims = { tiger: [0.8, 0.56, 0.07, 0.19], arena: [1.15, 0.62, 0.08, 0.2], ma3l: [1.1, 0.62, 0.08, 0.2], ma3f: [1.42, 0.66, 0.08, 0.21] }[model] || [0.8, 0.56, 0.07, 0.19];
  const { o } = deskUnit(dims[0], dims[1], dims[2], dims[3], body, model);
  const tex = screenTex(model.startsWith('ma') ? 'ma' : 'avo');
  const n = model === 'ma3f' ? 3 : model === 'tiger' ? 1 : 2;
  for (let i = 0; i < n; i++) {
    const sw = model === 'tiger' ? 0.34 : 0.33, x = n === 1 ? 0 : -((n - 1) * 0.36) / 2 + i * 0.36;
    const sc = screen(sw, sw * 0.6, tex); sc.position.set(x, dims[3] + 0.13, -dims[1] / 2 + 0.05); sc.rotation.x = -0.35; o.add(sc);
  }
  if (model.startsWith('ma')) [-1, 1].forEach((sd) => o.add(at(C(0.045, 0.045, 0.03, pm('#3B3D42', { r: 0.3, m: 0.5 }), 20), sd * (dims[0] / 2 - 0.1), dims[2] + 0.05, 0.08)));
  else o.add(at(C(0.035, 0.035, 0.025, pm('#3B3D42', { r: 0.3, m: 0.5 }), 20), dims[0] / 2 - 0.12, dims[2] + 0.06, 0.05));
  return o;
}
export function soundDesk(model) {
  const m = String(model || '').toUpperCase();
  if (m.includes('WING')) {
    const { o } = deskUnit(0.83, 0.6, 0.07, 0.2, pm('#1E1F23', { r: 0.45 }), 'wing');
    const sc = screen(0.24, 0.15, screenTex('wing')); sc.position.set(0, 0.29, -0.24); sc.rotation.x = -0.45; o.add(sc);
    o.add(at(B(0.3, 0.12, 0.04, pm('#1E1F23')), 0, 0.22, -0.27));
    return o;
  }
  const x32 = m.includes('X32');
  const { o } = deskUnit(0.89, 0.61, 0.08, 0.24, pm(x32 ? '#26292F' : '#2A2B2E', { r: 0.45 }), x32 ? 'x32' : 'm32');
  const sc = screen(0.17, 0.1, screenTex('m32')); sc.position.set(0.08, 0.27, -0.24); sc.rotation.x = -0.6; o.add(sc);
  o.add(at(B(0.86, 0.02, 0.02, pm(x32 ? '#2F6FD0' : '#9AA1AB', { r: 0.3, m: 0.7 })), 0, 0.085, 0.3)); // front trim
  return o;
}
function laptop() {
  const o = new THREE.Group(), alu = pm('#B8BEC6', { r: 0.35, m: 0.8 });
  o.add(at(B(0.34, 0.016, 0.235, alu), 0, 0.008, 0));
  o.add(at(B(0.28, 0.002, 0.1, pm('#202226')), 0, 0.017, 0.02));
  const lid = new THREE.Group(); lid.position.set(0, 0.016, -0.115); lid.rotation.x = -0.25; o.add(lid);
  lid.add(at(B(0.34, 0.225, 0.007, alu), 0, 0.112, -0.004));
  const sc = screen(0.31, 0.19, screenTex('laptop')); sc.position.set(0, 0.112, 0.001); lid.add(sc);
  return o;
}
function desktop() {
  const o = new THREE.Group(), blk = pm('#1A1B1F', { r: 0.4 });
  o.add(at(B(0.22, 0.012, 0.18, blk), -0.08, 0.006, -0.05));
  o.add(at(B(0.04, 0.28, 0.03, blk), -0.08, 0.15, -0.08));
  const sc = screen(0.53, 0.3, screenTex('laptop')); sc.position.set(-0.08, 0.36, -0.06); o.add(sc);
  o.add(at(B(0.44, 0.02, 0.13, pm('#2B2D33')), -0.08, 0.01, 0.1));
  o.add(at(B(0.06, 0.02, 0.1, pm('#2B2D33')), 0.2, 0.01, 0.1));
  o.add(at(B(0.18, 0.36, 0.34, pm('#202226', { r: 0.4, m: 0.3 })), 0.28, 0.18, -0.02));
  o.add(at(B(0.004, 0.02, 0.02, pm('#3A8DDE', { e: '#3A8DDE' })), 0.37, 0.32, 0.12));
  return o;
}
function camera(kind, op) {
  const o = new THREE.Group();
  const blk = pm('#16171A', { r: 0.45, m: 0.3 }), alu = pm('#7D848E', { r: 0.35, m: 0.8 });
  if (kind === 'ptz') {
    o.add(rod([0, 0, 0], [0, 1.6, 0], 0.02, alu));
    [0, 2.1, 4.2].forEach((a) => o.add(rod([0, 0.3, 0], [Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35], 0.012, alu)));
    o.add(at(B(0.16, 0.08, 0.16, pm('#E4E7EB', { r: 0.4 })), 0, 1.64, 0));
    o.add(at(S(0.075, pm('#E4E7EB', { r: 0.4 }), 16), 0, 1.75, 0.01));
    const ln = C(0.03, 0.03, 0.04, pm('#08080A', { r: 0.1 })); ln.rotation.x = Math.PI / 2; ln.position.set(0, 1.75, 0.08); o.add(ln);
    return o;
  }
  const headY = 1.32;
  [0.5, 2.6, 4.7].forEach((a) => o.add(rod([0, headY - 0.08, 0], [Math.sin(a) * 0.45, 0, Math.cos(a) * 0.45], 0.016, alu)));
  [0.5, 2.6, 4.7].forEach((a) => o.add(rod([0, 0.12, 0], [Math.sin(a) * 0.4, 0.06, Math.cos(a) * 0.4], 0.008, alu))); // spreader
  o.add(at(C(0.07, 0.08, 0.12, blk, 16), 0, headY - 0.02, 0)); // fluid head
  o.add(at(B(0.14, 0.22, 0.42, blk), 0, headY + 0.15, 0)); // camera body
  const lens = C(0.07, 0.06, 0.38, blk, 18); lens.rotation.x = Math.PI / 2; lens.position.set(0, headY + 0.16, 0.38); o.add(lens);
  const hood = C(0.1, 0.075, 0.08, blk, 4); hood.rotation.x = Math.PI / 2; hood.rotation.y = Math.PI / 4; hood.position.set(0, headY + 0.16, 0.6); o.add(hood);
  o.add(at(B(0.2, 0.13, 0.16, blk), -0.02, headY + 0.33, -0.12)); // viewfinder
  o.add(at(B(0.17, 0.1, 0.005, pm('#2E3A4F', { e: '#3B6E9E', ei: 0.6 })), -0.02, headY + 0.33, -0.205));
  o.add(at(B(0.01, 0.012, 0.012, pm('#FF2A2A', { e: '#FF2A2A', ei: 2 })), 0.08, headY + 0.27, 0.15)); // tally
  o.add(rod([-0.08, headY, -0.05], [-0.26, headY - 0.05, -0.5], 0.013, blk)); // pan bars
  o.add(rod([0.08, headY, -0.05], [0.26, headY - 0.05, -0.5], 0.013, blk));
  if (op) { const p = personModel('M', 'stand', 'operator', 2); p.position.set(0, 0, -0.75); o.add(p); }
  return o;
}
function switcher() {
  const o = new THREE.Group();
  const { o: panel } = deskUnit(0.72, 0.3, 0.05, 0.1, pm('#202226', { r: 0.4 }), 'atem');
  const btn = (c) => pm(c, { e: c, ei: 0.5, r: 0.4 });
  ['#E53935', '#43A047', '#ECEFF1'].forEach((c, row) => { for (let i = 0; i < 10; i++) panel.add(at(B(0.026, 0.012, 0.026, btn(i === 2 && row < 2 ? c : '#3A3D44')), -0.3 + i * 0.045, 0.1 - row * 0.012, -0.08 + row * 0.045)); });
  const tbar = B(0.02, 0.09, 0.02, pm('#9AA1AB', { m: 0.7, r: 0.3 })); tbar.position.set(0.32, 0.12, 0.05); tbar.rotation.x = -0.4; panel.add(tbar);
  panel.position.z = 0.08; o.add(panel);
  const mon = screen(0.6, 0.34, screenTex('multi')); mon.position.set(0, 0.42, -0.14); o.add(mon);
  o.add(at(B(0.05, 0.22, 0.04, pm('#1A1B1F')), 0, 0.12, -0.16)); o.add(at(B(0.24, 0.012, 0.16, pm('#1A1B1F')), 0, 0.006, -0.15));
  return o;
}
function scaffold(it, H) {
  const o = new THREE.Group(); const w = it.w, d = it.h;
  const tube = pm('#A7ADB5', { r: 0.35, m: 0.8 }), yel = pm('#C4A23A', { r: 0.5, m: 0.4 }), ply = pm('#9C7A4E', { r: 0.85 }), r = 0.024;
  const nx = Math.max(1, Math.round(w / 1.8)), nz = Math.max(1, Math.round(d / 2.4));
  const xs = Array.from({ length: nx + 1 }, (_, i) => -w / 2 + 0.05 + ((w - 0.1) * i) / nx), zs = Array.from({ length: nz + 1 }, (_, i) => -d / 2 + 0.05 + ((d - 0.1) * i) / nz);
  const top = H - 0.045, lifts = H > 1.2 ? [0.15, H / 2, top - 0.02] : [0.15, top - 0.02];
  xs.forEach((x) => zs.forEach((z) => { o.add(rod([x, 0.02, z], [x, top, z], r, tube)); o.add(at(B(0.15, 0.01, 0.15, tube), x, 0.005, z)); }));
  lifts.forEach((y) => {
    zs.forEach((z) => o.add(rod([xs[0], y, z], [xs[xs.length - 1], y, z], r, tube)));
    xs.forEach((x) => o.add(rod([x, y, zs[0]], [x, y, zs[zs.length - 1]], r, tube)));
  });
  for (let i = 0; i < nx; i++) [zs[0], zs[zs.length - 1]].forEach((z) => o.add(rod([xs[i], 0.15, z], [xs[i + 1], top - 0.02, z], r * 0.9, yel)));
  // plywood deck: boards with small gaps
  const nb = Math.max(3, Math.round(d / 0.3)), bw = (d - 0.02) / nb;
  for (let i = 0; i < nb; i++) o.add(at(B(w, 0.035, bw - 0.008, ply), 0, H - 0.018, -d / 2 + 0.01 + bw * (i + 0.5)));
  return o;
}
function ceilingBeam(it, depth, wallH) {
  const o = new THREE.Group();
  o.add(at(B(it.w, depth, it.h, pm('#CFCBC2', { r: 0.9 })), 0, wallH - depth / 2, 0));
  return o;
}
function fohTable(it, drape) {
  // the operator stands at the +z side (facing the stage), so the drape hangs on the stage side and the ends
  const o = new THREE.Group(); const t = table(it, it.w, it.h, 0.76, drape === 'none' ? 'none' : 'black'); t.rotation.y = Math.PI; o.add(t);
  if (drape !== 'none') { // console drape: back side too, operator side open
    const sm = pm('#101114', { r: 0.95, ds: true });
    o.add(at(B(it.w + 0.04, 0.012, it.h + 0.04, sm), 0, 0.765, 0));
  }
  return o;
}

/**
 * The 3D model for a venue item, or null when the plain shape is fine.
 * ctx: { hgt, wallH, onSurface (something under it, e.g. a table) }
 */
export function propModel(it, T, ctx, opt) {
  const v = (k) => opt(it, k);
  switch (it.type) {
    case 'door': return door(it, ctx.hgt || 2.2, !!it.open);
    case 'drumkit': return drumKit(v('finish'));
    case 'drumriser': return drumRiser(it, ctx.hgt || 0.4);
    case 'gtramp': return amp(it.w, it.z || 0.55, it.h, 'guitar');
    case 'bassamp': return amp(it.w, 1.25, it.h, 'bass');
    case 'keys': return keyboardStand(v('tiers'));
    case 'micstand': return micStand();
    case 'dibox': return diBox();
    case 'gtrstand': return guitarOnStand();
    case 'rostrum': return lectern(v('finish'));
    case 'ibm': case 'oblong': return table(it, it.w, it.h, ctx.hgt || 0.76, v('skirt'));
    case 'fohtable': return fohTable(it, v('drape'));
    case 'chairbanquet': return chair('banquet');
    case 'chairplain': return chair('plain');
    case 'flightcase': return flightCase(it, ctx.hgt || 0.8);
    case 'laptop': return laptop();
    case 'desktop': return desktop();
    case 'scaffold': return scaffold(it, ctx.hgt || 1.52);
    case 'ceilbeam': return ceilingBeam(it, Number(v('depth')) || 0.8, ctx.wallH);
    case 'ltdesk': { const o = new THREE.Group(); if (!ctx.onSurface) o.add(standTable(1.2, 0.75)); const d = lightingDesk(v('model')); d.position.y = ctx.onSurface ? 0 : 0.75; o.add(d); return o; }
    case 'switcher': { const o = new THREE.Group(); if (!ctx.onSurface) o.add(standTable(1.2, 0.75)); const d = switcher(); d.position.y = ctx.onSurface ? 0 : 0.75; o.add(d); return o; }
    case 'camera': return camera(v('kind'), v('op') !== 'no');
    default:
      if (T.person) {
        const o = new THREE.Group();
        const sit = v('pose') === 'sit';
        if (sit) o.add(chair('plain'));
        const p = personModel(T.person.sex, sit ? 'sit' : 'stand', T.person.role, it.id ? it.id.charCodeAt(it.id.length - 1) : 0);
        if (sit) p.position.z = -0.02;
        o.add(p);
        return o;
      }
      return null;
  }
}
/** A plain black table with a drape, for a desk placed straight on the floor. */
export function standTable(w, d) {
  const o = new THREE.Group(); const t = table({}, w, d, 0.75, 'black'); t.rotation.y = Math.PI; o.add(t); // drape on the stage side
  return o;
}
