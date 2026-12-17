// Turns the project into plain table rows for the PDF lists.
// No drawing here, so these can be tested on their own.
import { wallSpec, tvWidth } from '../model/led.js';
import { addrLabel } from '../model/lx.js';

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
        clash: patch.clash.has(f.key),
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
  return { rows, weight: r1(sum(rows, (r) => r.totWeight)), power: sum(rows, (r) => r.totPower), missing: rows.filter((r) => !r.weight || !r.power).map((r) => r.item) };
}

export function soundEquipment(sound, soundLib) {
  const items = sound.items || [];
  const speakers = items.filter((it) => it.kind === 'speaker' && soundLib.find((l) => l.id === it.libId));
  const rows = [
    ...tally(speakers, (it) => it.libId, (it) => {
      const l = soundLib.find((x) => x.id === it.libId);
      return { item: (l.brand + ' ' + l.model).trim(), type: l.type, weight: l.weight, power: l.power };
    }),
    ...tally(items.filter((it) => it.kind === 'mic'), (it) => it.micType || 'Wired', (it) => ({ item: 'Mic', type: it.micType || 'Wired', weight: 0, power: 0 })),
    ...tally(items.filter((it) => it.kind === 'console'), (it) => (it.brand || '') + '|' + (it.model || ''), (it) => ({ item: [it.brand, it.model].filter(Boolean).join(' ') || 'Console', type: 'FOH console', weight: 0, power: 0 })),
    ...tally(items.filter((it) => it.kind === 'stagebox'), (it) => it.channels || '', (it) => ({ item: 'Stage box' + (it.channels ? ` (${it.channels})` : ''), type: 'Stage box', weight: 0, power: 0 })),
    ...tally(items.filter((it) => it.kind === 'amp'), (it) => `${it.power || 0}|${it.weight || 0}`, (it) => ({ item: 'Amp rack', type: 'Amp rack', weight: it.weight, power: it.power })),
  ];
  const cables = (sound.cables || []).map((c) => ({ name: c.name, len: c.len }));
  return { rows, cables, cableTotal: r1(sum(cables, (c) => c.len)), weight: r1(sum(rows, (r) => r.totWeight)), power: sum(rows, (r) => r.totPower) };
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
    missing: panels.filter((r) => !r.weight || !r.power).map((r) => r.item),
  };
}

// What the full PDF will contain (pages with nothing in them are left out).
export function exportPlan({ project, fixtures, soundLib, ledLib }) {
  const lxOn = fixtures.length > 0 || project.lx.trusses.length > 0;
  const sndOn = project.sound.items.length > 0 || project.sound.cables.length > 0;
  const ledOn = project.led.walls.length > 0 || project.led.screens.length > 0;
  const pages = [{ id: 'plot-all', label: 'Combined plot (all departments)' }];
  if (lxOn) pages.push({ id: 'plot-lx', label: 'Lighting plot' });
  if (sndOn) pages.push({ id: 'plot-sound', label: 'Sound plot' });
  if (ledOn) pages.push({ id: 'plot-led', label: 'LED / video plot' });
  if (fixtures.length) pages.push({ id: 'patch', label: 'DMX patch list' }, { id: 'lx-eq', label: 'Lighting equipment list' });
  if (sndOn) pages.push({ id: 'snd-eq', label: 'Sound equipment list' });
  if (wirelessRows(project.sound).length) pages.push({ id: 'wireless', label: 'Wireless list' });
  if (ledOn) pages.push({ id: 'led-spec', label: 'LED wall spec sheet' });
  pages.push({ id: 'totals', label: 'Weight & power summary' });
  void soundLib; void ledLib;
  return pages;
}
