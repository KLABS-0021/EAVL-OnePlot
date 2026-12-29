// SketchUp (or any 3D app) model as a see-through guide in the 3D view.
// SketchUp's own .skp file is closed, so the model comes in as an export: DAE (Collada), OBJ, FBX, glTF / GLB.
// The file is kept on this device (IndexedDB); the project remembers its key, name and how it is placed.
import * as THREE from 'three';
import { get, set } from '../store/db.js';

export const MODEL_TYPES = '.dae,.obj,.fbx,.glb,.gltf';
export const MODEL_UNITS = [['auto', 'Auto'], ['m', 'Metres'], ['cm', 'Centimetres'], ['mm', 'Millimetres'], ['in', 'Inches'], ['ft', 'Feet']];
const UNIT_M = { m: 1, cm: 0.01, mm: 0.001, in: 0.0254, ft: 0.3048 };
export const MAX_MODEL_MB = 150;

export async function saveModelFile(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const key = `oneplot:model:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  await set(key, file);
  return { key, name: file.name, ext, mb: Math.round((file.size / 1048576) * 10) / 10, units: 'auto', x: 0, y: 0, lift: 0, rot: 0, opacity: 0.6, show: true };
}

const cache = new Map(); // key → Promise<{ object, size, unitsGuess }>

/** Load and read the model once (cached). Resolves to null if the file is not on this device. */
export function loadModel(info) {
  if (!info || !info.key) return Promise.resolve(null);
  if (cache.has(info.key)) return cache.get(info.key);
  const job = (async () => {
    const blob = await get(info.key);
    if (!blob) return null;
    const ext = info.ext;
    let object;
    if (ext === 'dae') {
      const { ColladaLoader } = await import('three/examples/jsm/loaders/ColladaLoader.js');
      object = new ColladaLoader().parse(await blob.text(), '').scene; // already in metres, Y up
    } else if (ext === 'obj') {
      const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js');
      object = new OBJLoader().parse(await blob.text());
    } else if (ext === 'fbx') {
      const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
      object = new FBXLoader().parse(await blob.arrayBuffer(), '');
    } else if (ext === 'glb' || ext === 'gltf') {
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const data = ext === 'glb' ? await blob.arrayBuffer() : await blob.text();
      object = await new Promise((ok, bad) => new GLTFLoader().parse(data, '', (g) => ok(g.scene), bad));
    } else throw new Error('This file type is not supported.');
    // a plain look that reads well as a guide: keep colours, see-through, both sides
    object.traverse((o) => {
      if (!o.isMesh) return;
      const old = Array.isArray(o.material) ? o.material[0] : o.material;
      const col = old && old.color ? old.color.clone() : new THREE.Color('#B8C2D0');
      o.material = new THREE.MeshStandardMaterial({ color: col, map: old && old.map ? old.map : null, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, roughness: 0.8 });
      o.raycast = () => {}; // a guide: clicks go through it
    });
    object.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(object);
    const size = box.getSize(new THREE.Vector3());
    const big = Math.max(size.x, size.y, size.z);
    // guess the units: the one that makes the model closest to a typical venue size (about 30 m)
    const guess = () => ['m', 'cm', 'mm', 'in'].map((u) => [u, Math.abs(Math.log((big * UNIT_M[u]) / 30))]).sort((a, b) => a[1] - b[1])[0][0];
    const unitsGuess = ext === 'dae' || ext === 'glb' || ext === 'gltf' || !big ? 'm' : guess();
    return { object, box, size, unitsGuess };
  })();
  cache.set(info.key, job);
  job.catch(() => cache.delete(info.key));
  return job;
}

/** Place the loaded model: scaled to metres, its corner at the room's corner, then moved / turned as set. */
export function placeModel(holder, loaded, info) {
  holder.clear();
  if (!loaded || !info || info.show === false) return null;
  const units = info.units && info.units !== 'auto' ? info.units : loaded.unitsGuess;
  const k = UNIT_M[units] || 1;
  const inner = new THREE.Group();
  inner.add(loaded.object);
  inner.scale.setScalar(k);
  // move the model so its lowest point sits on the floor and its back-left corner is at (0, 0)
  inner.position.set(-loaded.box.min.x * k, -loaded.box.min.y * k, -loaded.box.min.z * k);
  // some files come in lying down or on their side: turn them a quarter at a time, then stand them on the floor again
  const tip = new THREE.Group(); tip.add(inner);
  const q = (n) => ((Number(n) || 0) * Math.PI) / 180;
  tip.rotation.set(q(info.tipX), 0, q(info.tipZ)); tip.updateMatrixWorld(true);
  const tb = new THREE.Box3().setFromObject(tip), ts = tb.getSize(new THREE.Vector3());
  if (info.tipX || info.tipZ) tip.position.set(-tb.min.x, -tb.min.y, -tb.min.z);
  const turn = new THREE.Group();
  turn.add(tip);
  turn.position.set(Number(info.x) || 0, Number(info.lift) || 0, Number(info.y) || 0);
  turn.rotation.y = -((Number(info.rot) || 0) * Math.PI) / 180;
  const op = Math.max(0.05, Math.min(1, Number(info.opacity ?? 0.6)));
  loaded.object.traverse((o) => { if (o.isMesh) { o.material.opacity = op; o.material.transparent = op < 1; o.material.depthWrite = op >= 1; } });
  holder.add(turn);
  return { units, w: Math.round(ts.x * 10) / 10, d: Math.round(ts.z * 10) / 10, h: Math.round(ts.y * 10) / 10 };
}
