// Makes a project safe to open, however it was damaged: parts that make no sense are left out, the rest is kept.
import { normalizeProject } from '../model/project.js';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v) => v !== '' && v !== null && v !== undefined && typeof v !== 'boolean' && Number.isFinite(Number(v));
const pos = (v) => num(v) && Number(v) > 0;
const pt = (q) => isObj(q) && num(q.x) && num(q.y);

/** → { project, dropped } (dropped = how many damaged things were left out), or project: null when there is nothing to open. */
export function repairProject(raw) {
  if (!isObj(raw) || typeof raw.id !== 'string') return { project: null, dropped: 0 };
  let dropped = 0;
  const list = (v, ok, fix = (x) => x) => {
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v)) { dropped += 1; return []; }
    const seen = new Set();
    return v.filter((x) => { const y = isObj(x) && ok(x) && !(x.id !== undefined && seen.has(x.id)); if (!y) dropped += 1; else seen.add(x.id); return y; }).map(fix);
  };
  const obj = (v) => { if (v === undefined || v === null) return {}; if (!isObj(v)) { dropped += 1; return {}; } return v; };
  const each = (v, ok) => Object.fromEntries(Object.entries(obj(v)).filter(([, x]) => { const y = ok(x); if (!y) dropped += 1; return y; }));
  const N = (o, ks) => { const r = { ...o }; ks.forEach((k) => { if (r[k] !== undefined && r[k] !== '' && typeof r[k] !== 'number' && num(r[k])) r[k] = Number(r[k]); }); return r; };

  const info0 = obj(raw.info), str = (v, d = '') => (typeof v === 'string' ? v : num(v) ? String(v) : d);
  const info = { ...info0, event: str(info0.event) || 'Untitled event', venue: str(info0.venue), date: str(info0.date), designer: str(info0.designer), revision: str(info0.revision, 'A'), pax: num(info0.pax) ? Math.max(0, Number(info0.pax)) : 0 };

  const v0 = obj(raw.venue);
  const venue = { ...v0, width: pos(v0.width) ? Number(v0.width) : (dropped += 1, 30), length: pos(v0.length) ? Number(v0.length) : (dropped += 1, 20) };
  if (v0.shape === 'custom' && !(Array.isArray(v0.points) && v0.points.length >= 3 && v0.points.every((q) => Array.isArray(q) && num(q[0]) && num(q[1])))) { venue.shape = 'rect'; dropped += 1; }
  ['cutWidth', 'cutLength'].forEach((k) => { if (venue[k] !== undefined && !num(venue[k])) delete venue[k]; });
  if (v0.stage !== undefined && v0.stage !== null) {
    const st = obj(v0.stage);
    if ((st.w !== undefined && !num(st.w)) || (st.d !== undefined && !num(st.d))) { venue.stage = { preset: '12x6', w: 12, d: 6, shape: 'rect' }; dropped += 1; } else venue.stage = st;
  }

  const box = (i) => pt(i) && pos(i.w) && pos(i.h);
  const lx = obj(raw.lx), sound = obj(raw.sound), led = obj(raw.led), util = obj(raw.util), pixel = obj(raw.pixel), show = lx.show === undefined || lx.show === null ? null : obj(lx.show);
  const p = {
    ...raw, info, venue,
    items: list(raw.items, (i) => typeof i.type === 'string' && box(i), (i) => N(i, ['x', 'y', 'w', 'h', 'rot'])),
    lx: {
      ...lx,
      groups: list(lx.groups, (g) => typeof g.id === 'string' && !!g.lib && num(g.qty) && Number(g.qty) >= 0 && Number(g.qty) < 5000, (g) => ({ ...N(g, ['qty', 'fid', 'u', 'mode']), prefix: str(g.prefix) })),
      trusses: list(lx.trusses, (t) => pt(t) && (t.len === undefined || num(t.len)), (t) => ({ ...N(t, ['x', 'y', 'len', 'trim', 'angle']), name: str(t.name, 'Truss') })),
      placed: each(lx.placed, pt), addr: each(lx.addr, isObj),
      plotGroups: list(lx.plotGroups, (g) => Array.isArray(g.members) && g.members.every(isObj)),
      ...(show ? { show: { ...show, state: each(show.state, isObj), looks: list(show.looks, (l) => isObj(l.state)), move: isObj(show.move) ? show.move : { type: 'none', speed: 1, size: 3 } } } : {}),
    },
    sound: { ...sound, items: list(sound.items, (i) => pt(i) && typeof i.kind === 'string', (i) => N(i, ['x', 'y', 'rot'])), cables: list(sound.cables, (c) => Array.isArray(c.points) && c.points.every(pt)) },
    led: { ...led, walls: list(led.walls, (w) => pt(w) && pos(w.cols) && pos(w.rows), (w) => ({ ...N(w, ['x', 'y', 'cols', 'rows', 'rot']), strips: Array.isArray(w.strips) ? w.strips : [] })), screens: list(led.screens, pt) },
    util: { ...util, items: list(util.items, box) },
    pixel: { ...pixel, strips: list(pixel.strips, (s) => Array.isArray(s.points) && s.points.length > 0 && s.points.every(pt)) },
  };
  ['lx', 'sound', 'led', 'util', 'pixel'].forEach((k) => { Object.keys(p[k]).forEach((q) => { if (p[k][q] === undefined) delete p[k][q]; }); });
  if (sound.music && !(isObj(sound.music) && Array.isArray(sound.music.cues) && Array.isArray(sound.music.sections) && Array.isArray(sound.music.bars))) { p.sound.music = null; dropped += 1; }
  if (led.video && !(isObj(led.video) && typeof led.video.key === 'string')) { p.led.video = null; dropped += 1; }
  if (led.content && typeof led.content !== 'string') { p.led.content = null; dropped += 1; }
  if (raw.tables && !(isObj(raw.tables) && Array.isArray(raw.tables.list) && raw.tables.list.every(pt))) { delete p.tables; dropped += 1; }
  if (raw.view3d !== undefined) { p.view3d = obj(raw.view3d); if (p.view3d.model && !(isObj(p.view3d.model) && typeof p.view3d.model.key === 'string')) { p.view3d = { ...p.view3d, model: null }; dropped += 1; } }
  return { project: normalizeProject(p), dropped };
}

/** Is this a light preset that can be shown and used? */
export const goodPreset = (r) => isObj(r) && typeof r.name === 'string' && Array.isArray(r.groups) && r.groups.every((g) => isObj(g) && num(g.qty) && !!g.lib)
  && Array.isArray(r.trusses) && r.trusses.every((t) => isObj(t) && isObj(t.a) && num(t.a.dx) && num(t.a.dy)) && Array.isArray(r.lights) && r.lights.every((l) => isObj(l) && isObj(l.at) && num(l.at.dx) && num(l.at.dy));

/** Is this a library entry (light, speaker or LED panel) that can be used? */
export const goodGear = (kind, l) => isObj(l) && typeof l.id === 'string' && typeof l.model === 'string' && (kind !== 'led' || (pos(l.panelW) && pos(l.panelH) && pos(l.pitch))) && (kind !== 'lx' || (Array.isArray(l.modes) && l.modes.length > 0 && l.modes.every(isObj)));
