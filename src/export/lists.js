// Turns the project into plain table rows for the PDF lists.
// No drawing here, so these can be tested on their own.
import { wallSpec, tvWidth } from '../model/led.js';
import { addrLabel } from '../model/lx.js';
import { filled } from '../model/loads.js';
import { utilType, UTIL_GROUPS, CABLE_TYPES, cableLabel } from '../model/util.js';
import { stripLength, pixelCount, EFFECTS } from '../model/pixel.js';

const r1 = (n) => Math.round(n * 10) / 10;
const sum = (list, f) => list.reduce((t, x) => t + (Number(f(x)) || 0), 0);

// DMX patch: one row per fixture, sorted by universe then address.
export function patchRows(fixtures, patch) {
  return fixtures
    .map((f) => {
      const r = patch.res[f.key];
      return {
        key: f.key, name: f.name, fid: f.fid, model: f.model, mode: f.mode, ch: f.ch,
        u: r ? r.u : 0, a: r ? r.a : 0,
        addr: r ? addrLabel(r) : '-',
        range: r ? `${String(r.a).padStart(3, '0')}-${String(r.end).padStart(3, '0')}` : '-',
        pos: f.pos || (f.placed ? f.placed.pos : '') || 'Not placed',
        clash: patch.clash.has(f.key), noCh: !!f.noCh, tid: f.placed && f.placed.tid,
      };
    })
    .sort((x, y) => x.u - y.u || x.a - y.a || x.fid - y.fid);
}

// Groups rows by a key and counts them, keeping unit weight/power.
function tally(items, keyOf, info) {
  const map = new Map();
  items.forEach((it) => {
    const k = keyOf(it);
    if (!map.has(k)) map.set(k, { ...info(it), qty: 0 });
    map.get(k).qty += 1;
  });
  return [...map.values()].map((r) => ({ ...r, totWeight: r1((Number(r.weight) || 0) * r.qty), totPower: Math.round((Number(r.power) || 0) * r.qty) }));
}

export function lxEquipment(fixtures) {
  const rows = tally(fixtures, (f) => f.libId, (f) => ({ item: f.model, type: f.type, libId: f.libId, weight: f.weight, power: f.power }))
    .sort((a, b) => a.type.localeCompare(b.type) || a.item.localeCompare(b.item));
  return { rows, weight: r1(sum(rows, (r) => r.totWeight)), power: sum(rows, (r) => r.totPower), missing: rows.filter((r) => !filled(r.weight) || !filled(r.power)).map((r) => r.item) };
}

export function soundEquipment(sound, soundLib) {
  const items = sound.items || [];
  const known = (it) => soundLib.find((l) => l.id === it.libId);
  const speakers = items.filter((it) => it.kind === 'speaker' && known(it)), unknown = items.filter((it) => it.kind === 'speaker' && !known(it));
  const rows = [
    ...tally(speakers, (it) => it.libId, (it) => {
      const l = soundLib.find((x) => x.id === it.libId);
      return { item: (l.brand + ' ' + l.model).trim(), type: l.type, weight: l.weight, power: l.power };
    }),
    // on the plot but not in this device's speaker library: still listed, so nothing is forgotten
    ...tally(unknown, (it) => it.libId || '', (it) => ({ item: 'Unknown speaker', type: 'Not in the speaker library', weight: '', power: '', unknown: true })),
    ...tally(items.filter((it) => it.kind === 'mic'), (it) => it.micType || 'Wired', (it) => ({ item: 'Mic', type: it.micType || 'Wired', weight: 0, power: 0 })),
    ...tally(items.filter((it) => it.kind === 'console'), (it) => (it.brand || '') + '|' + (it.model || ''), (it) => ({ item: [it.brand, it.model].filter(Boolean).join(' ') || 'Console', type: 'FOH console', weight: 0, power: 0 })),
    ...tally(items.filter((it) => it.kind === 'stagebox'), (it) => it.channels || '', (it) => ({ item: 'Stage box' + (it.channels ? ` (${it.channels})` : ''), type: 'Stage box', weight: 0, power: 0 })),
    ...tally(items.filter((it) => it.kind === 'amp'), (it) => `${it.power || 0}|${it.weight || 0}`, (it) => ({ item: 'Amp rack', type: 'Amp rack', weight: it.weight, power: it.power })),
  ];
  const cables = cableRows(sound).filter((c) => c.kind === 'audio');
  return { rows, cables, unknown: unknown.length, cableTotal: r1(sum(cables, (c) => c.len)), missing: rows.filter((r) => /amp rack/i.test(r.type) || !['Mic', 'Stage box', 'FOH console'].includes(r.type) && r.item !== 'Mic').filter((r) => !filled(r.weight) || !filled(r.power)).map((r) => r.item), weight: r1(sum(rows, (r) => r.totWeight)), power: sum(rows, (r) => r.totPower) };
}

/** Every cable run with its type. */
export const cableRows = (sound) => (sound.cables || []).map((c) => ({ name: c.name, type: cableLabel(c.type), kind: c.type || 'audio', len: Number(c.len) || 0 }));

/** Utilities: what is on the plan by group, and the cable metres of each type. */
export function utilSheet(project) {
  const items = (project.util && project.util.items) || [];
  const spec = (i) => [i.amps && `${i.amps} A${i.phase === '3' ? ' 3-phase' : i.phase ? ' 1-phase' : ''}`, i.kva && `${i.kva} kVA`, i.kg && `${i.kg} kg`].filter(Boolean).join(', ') || '-';
  const rows = UTIL_GROUPS.flatMap(([g, label]) => items.filter((i) => utilType(i.type).group === g).map((i) => ({ group: label, name: i.name, type: utilType(i.type).label, spec: spec(i), at: `${r1(i.x)} m from left, ${r1(i.y)} m from the top wall` })));
  const cables = cableRows(project.sound);
  const byType = CABLE_TYPES.map(([id, label]) => ({ type: label, n: cables.filter((c) => c.kind === id).length, len: r1(sum(cables.filter((c) => c.kind === id), (c) => c.len)) })).filter((t) => t.n);
  return { rows, cables, byType, cableTotal: r1(sum(cables, (c) => c.len)) };
}

/** Pixel tape: one row per strip. */
export function pixelSheet(project) {
  const strips = (project.pixel && project.pixel.strips) || [];
  const rows = strips.map((s) => { const z = s.points.map((q) => q.z ?? s.z ?? 0), lo = r1(Math.min(...z)), hi = r1(Math.max(...z)); return { name: s.name, len: stripLength(s), ppm: s.ppm || 60, px: pixelCount(s), height: lo === hi ? `${lo} m` : `${lo} to ${hi} m`, effect: (EFFECTS.find((e) => e[0] === (s.effect || 'solid')) || EFFECTS[0])[1] }; });
  return { rows, len: r1(sum(rows, (r) => r.len)), px: sum(rows, (r) => r.px) };
}

// Wireless list: every mic that is not wired, numbered (no frequencies).
export function wirelessRows(sound) {
  let n = 0;
  return (sound.items || [])
    .filter((it) => it.kind === 'mic' && (it.micType || 'Wired') !== 'Wired')
    .map((it) => ({ no: ++n, name: it.name || `${it.micType} ${n}`, type: it.micType }));
}

export function ledSheet(led, ledLib) {
  const walls = (led.walls || []).map((w) => {
    const s = wallSpec(w, ledLib);
    const main = ledLib.find((l) => l.id === w.libId);
    return {
      name: w.name, panel: main ? main.model : '-', grid: `${w.cols} x ${w.rows}`,
      strips: (w.strips || []).map((st) => `${st.side} ${(ledLib.find((l) => l.id === st.libId) || {}).model || '?'}`).join(', ') || 'None',
      size: `${s.widthM} x ${s.heightM} m`, px: `${s.pxW} x ${s.pxH}`,
      panels: s.panels.map((p) => `${p.lib.model} x ${p.count}`).join(', '),
      curve: Number(w.curve) ? `${w.curve} deg` : 'Flat', mount: w.mount === 'flown' ? 'Flown' : 'Ground stack',
      weight: s.weight, power: s.power, warnings: s.warnings, spec: s,
    };
  });
  const screens = (led.screens || []).map((t) => ({ name: t.name, size: `${t.size}"`, width: `${r1(tvWidth(t.size) * 100) / 100} m`, use: t.use, mount: t.mount }));
  const panelTotals = {};
  walls.forEach((w) => w.spec.panels.forEach((p) => {
    const k = p.lib.id;
    if (!panelTotals[k]) panelTotals[k] = { item: p.lib.model, qty: 0, weight: Number(p.lib.weight) || 0, power: Number(p.lib.power) || 0 };
    panelTotals[k].qty += p.count;
  }));
  const panels = Object.values(panelTotals).map((r) => ({ ...r, totWeight: r1(r.weight * r.qty), totPower: Math.round(r.power * r.qty) }));
  const tvs = tally(led.screens || [], (t) => String(t.size), (t) => ({ item: `${t.size}" TV / monitor`, weight: 0, power: 0 }));
  return {
    walls, screens, panels, tvs,
    weight: r1(sum(panels, (r) => r.totWeight)), power: sum(panels, (r) => r.totPower),
    missing: panels.filter((r) => !filled(r.weight) || !filled(r.power)).map((r) => r.item),
  };
}

// What the full PDF will contain (pages with nothing in them are left out).
export function exportPlan({ project, fixtures, soundLib, ledLib }) {
  const lxOn = fixtures.length > 0 || project.lx.trusses.length > 0;
  const cables = project.sound.cables || [];
  const sndOn = project.sound.items.length > 0 || cables.some((c) => (c.type || 'audio') === 'audio');
  const utilOn = ((project.util && project.util.items) || []).length > 0 || cables.length > 0;
  const pixOn = ((project.pixel && project.pixel.strips) || []).length > 0;
  const ledOn = project.led.walls.length > 0 || project.led.screens.length > 0;
  const pages = [{ id: 'plot-all', label: 'Combined plot (all departments)' }];
  if (lxOn) pages.push({ id: 'plot-lx', label: 'Lighting plot' });
  if (sndOn) pages.push({ id: 'plot-sound', label: 'Sound plot' });
  if (ledOn) pages.push({ id: 'plot-led', label: 'LED / video plot' });
  if (pixOn) pages.push({ id: 'plot-pixel', label: 'Pixel tape plot' });
  if (utilOn) pages.push({ id: 'plot-util', label: 'Utilities plot (power, cables, rigging)' });
  if (fixtures.length) pages.push({ id: 'patch', label: 'DMX patch list' }, { id: 'lx-eq', label: 'Lighting equipment list' });
  if (project.lx.trusses.length) pages.push({ id: 'truss-load', label: 'Truss load' });
  if (sndOn) pages.push({ id: 'snd-eq', label: 'Sound equipment list' });
  if (wirelessRows(project.sound).length) pages.push({ id: 'wireless', label: 'Wireless list' });
  if (ledOn) pages.push({ id: 'led-spec', label: 'LED wall spec sheet' });
  if (pixOn) pages.push({ id: 'pixel-eq', label: 'Pixel tape list' });
  if (utilOn) pages.push({ id: 'util-eq', label: 'Utilities & cable list' });
  pages.push({ id: 'totals', label: 'Weight & power summary' });
  void soundLib; void ledLib;
  return pages;
}
