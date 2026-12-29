// See-through level per department in the 3D view (0 = hidden, 1 = solid).
// Materials are shared between items, so a faded department gets its own see-through copies.
const DEPTS = { lx: ['lx'], sound: ['sound'], led: ['led'], pixel: ['pixel'], util: ['util'], venue: ['room', 'seating'] };

function copyOf(m, k) {
  if (m.isShaderMaterial) return m;
  const c = m.clone();
  c.opacity = m.opacity * k; c.transparent = true;
  if (k < 0.7) c.depthWrite = false;
  return c;
}
export function applyFade(groups, fade = {}) {
  Object.entries(DEPTS).forEach(([dept, names]) => {
    const k = Math.max(0, Math.min(1, Number(fade?.[dept] ?? 1)));
    names.forEach((n) => {
      const g = groups[n]; if (!g) return;
      if (n !== 'util') g.visible = k > 0;
      if (k >= 1 && !g.userData.faded) return;
      g.traverse((o) => {
        if (!o.material) return;
        const u = o.userData;
        if (u.fadeCopy === o.material && u.fadeK === k) return;
        if (u.fadeCopy !== o.material) u.fadeBase = o.material; // new or changed since
        if (u.fadeCopy) { (Array.isArray(u.fadeCopy) ? u.fadeCopy : [u.fadeCopy]).forEach((m) => { if (!m.isShaderMaterial) m.dispose(); }); u.fadeCopy = null; }
        if (k >= 1) { o.material = u.fadeBase; return; }
        o.material = Array.isArray(u.fadeBase) ? u.fadeBase.map((m) => copyOf(m, k)) : copyOf(u.fadeBase, k);
        u.fadeCopy = o.material; u.fadeK = k;
      });
      g.userData.faded = k < 1;
    });
  });
  if (groups.beams) groups.beams.visible = Number(fade?.lx ?? 1) > 0;
}
