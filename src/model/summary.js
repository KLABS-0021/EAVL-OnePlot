// Overview summaries: what each department has on the plan, counted automatically.
import { itemType } from './items.js';
import { utilSummary, utilType } from './util.js';
import { wallSpec } from './led.js';
import { stripLength, pixelCount } from './pixel.js';
import { SEATING } from './project.js';

const tally = (list, keyOf) => { const m = new Map(); list.forEach((x) => { const k = keyOf(x); if (k) m.set(k, (m.get(k) || 0) + 1); }); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
const m1 = (n) => Math.round(n * 10) / 10;

/**
 * { lx, sound, led, pixel, util, venue }: each { count (headline number), unit, rows: [[label, value]] }.
 * ctx: { fixtures (expanded lights), library (fixture library), soundLib, ledLib, pax }
 */
export function deptSummaries(project, { fixtures = [], soundLib = [], ledLib = [], pax = 0 } = {}) {
  const libName = (lib, id) => { const l = lib.find((x) => x.id === id); return l ? `${l.brand ? l.brand + ' ' : ''}${l.model}` : 'Unknown'; };
  // lighting
  const lit = fixtures.filter((f) => f.placed && f.placed.pos !== 'Parking');
  const trusses = project.lx.trusses || [];
  const trussLen = trusses.reduce((a, t) => a + ((t.kind || 'straight') === 'circle' ? Math.PI * (Number(t.len) || 0) : Number(t.len) || 0), 0);
  const lxWeight = fixtures.reduce((a, f) => a + (f.weight || 0), 0);
  const lxPower = fixtures.reduce((a, f) => a + (f.power || 0), 0);
  const desks = project.items.filter((i) => i.type === 'ltdesk');
  const lx = { count: fixtures.length, unit: fixtures.length === 1 ? 'light' : 'lights', rows: [
    ...tally(fixtures, (f) => f.model).map(([k, n]) => [k, `× ${n}`]),
    ...(fixtures.length && lit.length < fixtures.length ? [['Not placed yet', fixtures.length - lit.length]] : []),
    ['Trusses', trusses.length ? `${trusses.length} · ${m1(trussLen)} m` : 'none'],
    ...(desks.length ? [['Lighting desks', desks.length]] : []),
    ...(lxWeight || lxPower ? [['Weight / power', `${Math.round(lxWeight)} kg · ${m1(lxPower / 1000)} kW`]] : []),
  ] };
  // sound
  const si = project.sound.items || [];
  const speakers = si.filter((i) => i.kind === 'speaker');
  const sound = { count: si.length, unit: si.length === 1 ? 'item' : 'items', rows: [
    ...tally(speakers, (i) => libName(soundLib, i.libId)).map(([k, n]) => [k, `× ${n}`]),
    ...tally(si.filter((i) => i.kind === 'mic'), (i) => `${i.micType || 'Wired'} mic`).map(([k, n]) => [k, `× ${n}`]),
    ...tally(si.filter((i) => i.kind === 'console'), (i) => `Mixer ${i.model || 'M32'}`).map(([k, n]) => [k, `× ${n}`]),
    ...tally(si.filter((i) => !['speaker', 'mic', 'console'].includes(i.kind)), (i) => ({ stagebox: 'Stage box', amp: 'Amp rack' }[i.kind] || i.kind)).map(([k, n]) => [k, `× ${n}`]),
    ...tally(project.items.filter((i) => itemType(i.type).group === 'backline'), (i) => itemType(i.type).label).map(([k, n]) => [k, `× ${n}`]),
  ] };
  // LED / video
  const walls = project.led.walls || [], screens = project.led.screens || [];
  const panels = new Map();
  walls.forEach((w) => { const sp = wallSpec(w, ledLib); (sp.panels || []).forEach((p) => panels.set(p.lib.model || p.lib.id, (panels.get(p.lib.model || p.lib.id) || 0) + p.count)); });
  const cams = project.items.filter((i) => i.type === 'camera');
  const led = { count: walls.length + screens.length, unit: 'walls & screens', rows: [
    ...walls.map((w) => { const sp = wallSpec(w, ledLib); return [w.name || 'LED wall', `${m1(sp.widthM || 0)} × ${m1(sp.heightM || 0)} m`]; }),
    ...[...panels.entries()].map(([k, n]) => [`Panels · ${k}`, `× ${n}`]),
    ...tally(screens, (t) => `${t.use || 'Screen'} ${t.size}"`).map(([k, n]) => [k, `× ${n}`]),
    ...(cams.length ? [['Cameras', cams.length]] : []),
    ...(project.items.some((i) => i.type === 'switcher') ? [['Vision switcher', project.items.filter((i) => i.type === 'switcher').length]] : []),
  ] };
  // pixel
  const strips = (project.pixel && project.pixel.strips) || [];
  const pixel = { count: strips.length, unit: strips.length === 1 ? 'strip' : 'strips', rows: [
    ...strips.map((x) => [x.name, `${stripLength(x)} m`]),
    ...(strips.length ? [['Total', `${m1(strips.reduce((a, x) => a + stripLength(x), 0))} m · ${strips.reduce((a, x) => a + pixelCount(x), 0).toLocaleString()} px`]] : []),
  ] };
  // utilities: power, generators, hang points, hoists… counted automatically
  const us = utilSummary(project), ui = project.util.items || [];
  const kva = ui.filter((i) => i.type === 'generator').reduce((a, g) => a + (Number(g.kva) || 0), 0);
  const util = { count: ui.length, unit: ui.length === 1 ? 'item' : 'items', rows: [
    ...Object.entries(us.counts).map(([t, n]) => [utilType(t).label, t === 'generator' && kva ? `× ${n} · ${kva} kVA` : `× ${n}`]),
    ...(us.rigLoad ? [['Rigging load', `${Math.round(us.rigLoad)} kg`]] : []),
    ...(us.cableTotal ? [['Cable runs', `${us.cableTotal} m`]] : []),
  ] };
  // venue
  const st = project.venue.stage;
  const venue = { count: pax, unit: 'pax', rows: [
    ['Room', `${project.venue.width} × ${project.venue.length} m`],
    ...(st && st.w ? [['Stage', `${st.w} × ${st.d} m`]] : []),
    ['Seating', (SEATING.find((x) => x.id === project.venue.seating) || {}).label || project.venue.seating || '—'],
    ...tally(project.items.filter((i) => !itemType(i.type).dept && itemType(i.type).group !== 'backline'), (i) => itemType(i.type).label).slice(0, 12).map(([k, n]) => [k, `× ${n}`]),
  ] };
  return { lx, sound, led, pixel, util, venue };
}
