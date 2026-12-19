// 3D preview of the Pixel tab: each LED tape strip is a row of tiny bright pixels with a soft glow,
// in a thin aluminium channel. updatePixel() recolours them every frame.
import * as THREE from 'three';
import { stripSamples, pixelColor } from '../model/pixel.js';

let glowTex = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}
const channelMat = new THREE.MeshLambertMaterial({ color: '#B8BEC6' });

export function buildPixel(g) {
  g.traverse((o) => { if (o.geometry && o.geometry !== CH) o.geometry.dispose(); if (o.material && o.material.userData.own) o.material.dispose(); });
  g.clear();
  g.userData.strips = [];
}
const CH = new THREE.BoxGeometry(1, 1, 1);

/** Build the strips of the project (call again when they change). */
export function buildPixelStrips(g, project) {
  buildPixel(g);
  const strips = (project.pixel && project.pixel.strips) || [];
  for (const strip of strips) {
    const sm = stripSamples(strip, 900);
    if (!sm.length) continue;
    const pos = new Float32Array(sm.length * 3), col = new Float32Array(sm.length * 3);
    sm.forEach((p, i) => { pos[i * 3] = p.x; pos[i * 3 + 1] = p.z + 0.012; pos[i * 3 + 2] = p.y; });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const ca = new THREE.BufferAttribute(col, 3); ca.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('color', ca);
    const core = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.05, vertexColors: true, sizeAttenuation: true }));
    const glow = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.34, map: glowTexture(), vertexColors: true, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    core.material.userData.own = true; glow.material.userData.own = true;
    glow.renderOrder = 3;
    g.add(core, glow);
    // aluminium channel along each straight piece
    const pts = strip.closed && strip.points.length > 2 ? [...strip.points, strip.points[0]] : strip.points;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 0.01) continue;
      const m = new THREE.Mesh(CH, channelMat);
      m.scale.set(len, 0.01, 0.022); m.position.set((a.x + b.x) / 2, (strip.z || 0) + 0.004, (a.y + b.y) / 2); m.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
      g.add(m);
    }
    g.userData.strips.push({ strip, samples: sm, color: ca });
  }
}

/** Recolour every pixel for time t (seconds). ctx: { colors, bpm } — see model/pixel.js. */
export function updatePixel(g, t, ctx = {}) {
  for (const s of g.userData.strips || []) {
    const a = s.color.array;
    for (let i = 0; i < s.samples.length; i++) {
      const c = pixelColor(s.strip, s.samples[i].u, t, ctx);
      a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2];
    }
    s.color.needsUpdate = true;
  }
}
