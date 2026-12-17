// Items you can add to the venue ("Add item" list), grouped like on a real job.
// w × h = footprint in metres (width × depth on the plan), z = height in metres (3D).
// shape tells the 2D plot how to draw it; deck = something people stand on (stage, riser, runway, steps).

export const ITEM_GROUPS = [
  ['building', 'Building'],
  ['stage', 'Stage area'],
  ['foh', 'Front of house'],
  ['fnb', 'Food & drinks'],
  ['tables', 'Tables'],
  ['backstage', 'Backstage'],
];

export const ITEM_TYPES = [
  // Building
  { id: 'pillar', group: 'building', label: 'Pillar', w: 0.8, h: 0.8, z: null, shape: 'rect', fill: '#1B2430', stroke: '#1B2430', blocks: true },
  { id: 'door', group: 'building', label: 'Door', w: 1.8, h: 0.3, z: 2.2, shape: 'door', fill: 'none', stroke: '#3C4757', blocks: false },
  { id: 'power13', group: 'building', label: 'Power 13A', w: 0.5, h: 0.5, z: null, shape: 'circle', fill: '#FFFFFF', stroke: '#3C4757', blocks: false, fixed: true },
  { id: 'power3p', group: 'building', label: 'Power 3-phase', w: 0.6, h: 0.6, z: null, shape: 'rect', fill: '#C4320A', stroke: '#C4320A', blocks: false, fixed: true },
  { id: 'smoke', group: 'building', label: 'Smoke detector', w: 0.5, h: 0.5, z: null, shape: 'smoke', fill: '#FFFFFF', stroke: '#B42318', blocks: false, fixed: true },
  { id: 'console', group: 'building', label: 'Console area (FOH)', w: 6, h: 3, z: 0.02, shape: 'area', fill: '#E8EFFC', stroke: '#1F5FD6', blocks: true },
  { id: 'foyerout', group: 'building', label: 'Foyer (outside the room)', w: 14, h: 8, z: 0.02, shape: 'room', fill: '#FBF6EA', stroke: '#B54708', blocks: false },
  { id: 'foyer', group: 'building', label: 'Foyer area (inside the room)', w: 10, h: 4, z: 0.02, shape: 'area', fill: '#FBF6EA', stroke: '#B54708', blocks: false },
  { id: 'label', group: 'building', label: 'Text label', w: 3, h: 0.8, z: null, shape: 'text', fill: 'none', stroke: 'none', blocks: false },
  // Stage area (decks: people stand on them, height = how high the top is)
  { id: 'riser', group: 'stage', label: 'Stage deck / riser', w: 4, h: 2, z: 0.4, shape: 'rect', fill: '#F1F3F6', stroke: '#1B2430', blocks: true, deck: true },
  { id: 'roundstage', group: 'stage', label: 'Round stage', w: 4, h: 4, z: 0.6, shape: 'circle', fill: '#F1F3F6', stroke: '#1B2430', blocks: true, deck: true, round: true },
  { id: 'runway', group: 'stage', label: 'Runway / catwalk', w: 2, h: 8, z: 0.6, shape: 'rect', fill: '#F1F3F6', stroke: '#1B2430', blocks: true, deck: true },
  { id: 'steps', group: 'stage', label: 'Stage steps', w: 1.2, h: 0.9, z: null, shape: 'steps', fill: '#E4E7EC', stroke: '#3C4757', blocks: true, deck: true },
  { id: 'scaffold', group: 'stage', label: 'Scaffolding (for LED / set)', w: 6, h: 1.5, z: 4, shape: 'scaffold', fill: '#F2F4F7', stroke: '#475467', blocks: true },
  { id: 'djbooth', group: 'stage', label: 'DJ booth', w: 2, h: 1, z: 1.1, shape: 'rect', fill: '#2B2D33', stroke: '#1B2430', blocks: true },
  { id: 'rostrum', group: 'stage', label: 'Emcee rostrum / podium', w: 0.7, h: 0.5, z: 1.2, shape: 'rect', fill: '#6B4F3A', stroke: '#3B2A1E', blocks: true },
  { id: 'dancefloor', group: 'stage', label: 'Dance floor', w: 6, h: 6, z: 0.02, shape: 'area', fill: '#EDE7F6', stroke: '#7A5AF8', blocks: true },
  { id: 'flowers', group: 'stage', label: 'Flower stand', w: 0.6, h: 0.6, z: 1.4, shape: 'circle', fill: '#FCE7F3', stroke: '#C11574', blocks: true, round: true },
  // Front of house
  { id: 'registration', group: 'foh', label: 'Registration counter', w: 3, h: 0.6, z: 1.0, shape: 'rect', fill: '#FFFFFF', stroke: '#3C4757', blocks: true },
  { id: 'backdrop', group: 'foh', label: 'Photo backdrop', w: 3, h: 0.3, z: 2.4, shape: 'rect', fill: '#E0E7FF', stroke: '#3538CD', blocks: true },
  { id: 'carpet', group: 'foh', label: 'Red carpet', w: 1.5, h: 10, z: 0.01, shape: 'area', fill: '#FEE4E2', stroke: '#B42318', blocks: false },
  { id: 'rope', group: 'foh', label: 'Rope barrier', w: 2, h: 0.1, z: 1.0, shape: 'rect', fill: '#C9A55B', stroke: '#8A6D2F', blocks: true },
  // Food & drinks
  { id: 'buffet', group: 'fnb', label: 'Buffet line', w: 6, h: 0.9, z: 0.76, shape: 'rect', fill: '#FFFFFF', stroke: '#3C4757', blocks: true },
  { id: 'bar', group: 'fnb', label: 'Bar counter', w: 3, h: 0.7, z: 1.1, shape: 'rect', fill: '#3B2A1E', stroke: '#1B2430', blocks: true },
  { id: 'cake', group: 'fnb', label: 'Cake table', w: 1.2, h: 1.2, z: 0.76, shape: 'circle', fill: '#FFFFFF', stroke: '#3C4757', blocks: true, round: true },
  // Tables
  { id: 'ibm', group: 'tables', label: 'IBM table (narrow)', w: 1.8, h: 0.45, z: 0.76, shape: 'rect', fill: '#FFFFFF', stroke: '#3C4757', blocks: true },
  { id: 'oblong', group: 'tables', label: 'Oblong table', w: 1.8, h: 0.75, z: 0.76, shape: 'rect', fill: '#FFFFFF', stroke: '#3C4757', blocks: true },
  { id: 'roundtable', group: 'tables', label: 'Round table', w: 1.8, h: 1.8, z: 0.76, shape: 'circle', fill: '#FFFFFF', stroke: '#3C4757', blocks: true, round: true },
  // Backstage
  { id: 'drape', group: 'backstage', label: 'Drape (pipe & drape)', w: 3, h: 0.1, z: 3, shape: 'rect', fill: '#1B2430', stroke: '#1B2430', blocks: true },
  { id: 'greenroom', group: 'backstage', label: 'Green room / holding area', w: 5, h: 4, z: 0.02, shape: 'area', fill: '#ECFDF3', stroke: '#039855', blocks: true },
  { id: 'crewtable', group: 'backstage', label: 'Crew table', w: 1.8, h: 0.75, z: 0.76, shape: 'rect', fill: '#F2F4F7', stroke: '#3C4757', blocks: true },
];

// Items that move with the main stage when you drag it (its steps and its back drape).
export const movesWithStage = (it) => it.type === 'steps' || !!it.stageDrape;

export const itemType = (id) => ITEM_TYPES.find((t) => t.id === id) || ITEM_TYPES[0];

// Footprint of an item on the plan after it is turned (any angle): the box around it, lined up with the room.
// item.w × item.h are its own width and depth (before turning).
export function itemBox(item) {
  const a = (((Number(item.rot) || 0) % 360) * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const r2 = (n) => Math.round(n * 100) / 100;
  if (itemType(item.type).round) return { w: item.w, h: item.w };
  return { w: r2(item.w * c + item.h * s), h: r2(item.w * s + item.h * c) };
}
/** A plan point in the item's own coordinates (0,0 = its centre, x along its width). */
export function toItemLocal(item, x, y) {
  const a = (-(Number(item.rot) || 0) * Math.PI) / 180, dx = x - item.x, dy = y - item.y;
  return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
}
/** Is the plan point on the item? */
export function inItem(item, x, y) {
  if (itemType(item.type).round) return Math.hypot(x - item.x, y - item.y) <= item.w / 2;
  const p = toItemLocal(item, x, y);
  return Math.abs(p.x) <= item.w / 2 && Math.abs(p.y) <= item.h / 2;
}

// Height of an item's top (3D). Decks use their own height; steps match what they lead up to.
export function itemHeight(item, stageH = 1) {
  const t = itemType(item.type);
  if (item.type === 'steps') return Number(item.height ?? stageH);
  if (item.height !== undefined && item.height !== null && item.height !== '') return Number(item.height);
  return t.z ?? 0;
}
