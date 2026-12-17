// Utilities: power, cables, rigging, crew comms and safety — the things that connect the whole show.
// Hidden in LX / SX / LED so those plots stay clean; shown in Utilities and (if switched on) Overview.

export const UTIL_GROUPS = [['power', 'Power'], ['cables', 'Cables'], ['rigging', 'Rigging'], ['crew', 'Crew'], ['safety', 'Safety']];

// w × h = footprint (m), z = height (m) or 'ceiling', code = short tag on the plot
export const UTIL_TYPES = [
  { id: 'db', group: 'power', label: 'Power DB', code: 'DB', w: 0.6, h: 0.4, z: 1.0, color: '#C4320A', fields: ['amps', 'phase'] },
  { id: 'generator', group: 'power', label: 'Generator', code: 'GEN', w: 2.5, h: 1.2, z: 1.6, color: '#7A2E0E', fields: ['kva'] },
  { id: 'powerdrop', group: 'power', label: 'Power drop', code: 'PD', w: 0.4, h: 0.4, z: 0.3, color: '#F04438', fields: ['amps'] },
  { id: 'ramp', group: 'cables', label: 'Cable ramp', code: 'RAMP', w: 0.9, h: 0.6, z: 0.07, color: '#FDB022' },
  { id: 'tray', group: 'cables', label: 'Cable tray / trench', code: 'TRAY', w: 3, h: 0.3, z: 0.1, color: '#98A2B3' },
  { id: 'hangpoint', group: 'rigging', label: 'Hang point', code: 'HP', w: 0.4, h: 0.4, z: 'ceiling', color: '#B42318', fields: ['kg'] },
  { id: 'motor', group: 'rigging', label: 'Chain motor', code: 'M', w: 0.4, h: 0.4, z: 'ceiling', color: '#1B2430', fields: ['kg'] },
  { id: 'intercom', group: 'crew', label: 'Intercom station', code: 'COM', w: 0.4, h: 0.3, z: 1.0, color: '#0E9384' },
  { id: 'switch', group: 'crew', label: 'Network switch', code: 'NET', w: 0.5, h: 0.4, z: 0.9, color: '#1F5FD6' },
  { id: 'wifi', group: 'crew', label: 'Wi-Fi point', code: 'WIFI', w: 0.3, h: 0.3, z: 2.2, color: '#3538CD' },
  { id: 'exit', group: 'safety', label: 'Fire exit (keep clear)', code: 'EXIT', w: 1.8, h: 1.2, z: 0.01, color: '#039855' },
  { id: 'extinguisher', group: 'safety', label: 'Fire extinguisher', code: 'FE', w: 0.3, h: 0.3, z: 0.6, color: '#D92D20' },
];
export const utilType = (id) => UTIL_TYPES.find((t) => t.id === id) || UTIL_TYPES[0];

export const CABLE_TYPES = [
  ['power', 'Power', '#C4320A'], ['dmx', 'DMX', '#1F5FD6'], ['audio', 'Audio', '#DC6803'], ['video', 'Video', '#7A5AF8'], ['network', 'Network', '#0E9384'],
];
export const cableColor = (type) => (CABLE_TYPES.find((c) => c[0] === (type || 'audio')) || CABLE_TYPES[2])[2];
export const cableLabel = (type) => (CABLE_TYPES.find((c) => c[0] === (type || 'audio')) || CABLE_TYPES[2])[1];

export function emptyUtil() { return { items: [], show: true }; }

let n = 0;
export function newUtilItem(type, x, y, count = 0) {
  const t = utilType(type);
  n += 1;
  return { id: 'u_' + Math.random().toString(36).slice(2, 8) + n, type, name: `${t.code} ${count + 1}`, x, y, rot: 0, w: t.w, h: t.h, ...(type === 'db' ? { amps: 63, phase: '3' } : type === 'powerdrop' ? { amps: 32 } : type === 'generator' ? { kva: 100 } : t.fields && t.fields.includes('kg') ? { kg: 500 } : {}) };
}

/** Totals for the Utilities panel and the PDF: cable metres by type, DB amps, rigging load. */
export function utilSummary(project) {
  const cables = (project.sound && project.sound.cables) || [];
  const byType = {};
  cables.forEach((c) => { const k = c.type || 'audio'; byType[k] = Math.round(((byType[k] || 0) + (Number(c.len) || 0)) * 10) / 10; });
  const items = (project.util && project.util.items) || [];
  const dbs = items.filter((i) => i.type === 'db' || i.type === 'powerdrop');
  const rig = items.filter((i) => i.type === 'hangpoint' || i.type === 'motor');
  return {
    byType,
    cableTotal: Math.round(cables.reduce((a, c) => a + (Number(c.len) || 0), 0) * 10) / 10,
    power: dbs.map((d) => ({ name: d.name, amps: d.amps, phase: d.phase })),
    rigLoad: rig.reduce((a, r) => a + (Number(r.kg) || 0), 0),
    counts: items.reduce((m, i) => ({ ...m, [i.type]: (m[i.type] || 0) + 1 }), {}),
  };
}
