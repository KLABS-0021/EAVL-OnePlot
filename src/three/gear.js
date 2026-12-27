// The gear modelled in Blender (tools/make_models.py): lights, speakers, wedges and the lectern.
import * as THREE from 'three';
import DATA from './gearData.js';
import { pm } from './props.js';

const bytes = (b) => { const s = atob(b), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; };
const cache = {};
function geoOf(model, part) {
  const k = model + '/' + part;
  if (!cache[k]) {
    const [p, n, i] = DATA[model][part].map(bytes);
    const g = new THREE.BufferGeometry(), P = new Int16Array(p), N = new Int8Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P, (v) => v / 10000), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(N, (v) => v / 127), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((P.length / 3) * 2), 2)); // the same set as the built-in shapes, so parts merge
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(i), 1));
    g.userData.shared = true;
    cache[k] = g;
  }
  return cache[k];
}
const MATS = {
  body: () => pm('#24262C', { r: 0.42, m: 0.15 }), dark: () => pm('#0F1013', { r: 0.7 }), metal: () => pm('#8E959F', { r: 0.35, m: 0.6 }),
  cab: () => pm('#1B1C20', { r: 0.75 }), grille: () => pm('#2C2F36', { r: 0.5, m: 0.4 }), screen: () => pm('#0B1A2B', { r: 0.2, e: '#2E90FA', ei: 0.35 }),
};
/** One Blender model as a group. Give your own materials for parts that change colour. */
export function gear(model, own = {}) {
  const o = new THREE.Group();
  Object.keys(DATA[model]).forEach((part) => o.add(new THREE.Mesh(geoOf(model, part), own[part] || (MATS[part] || MATS.body)())));
  return o;
}
