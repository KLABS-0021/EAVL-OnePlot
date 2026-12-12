// Building items you can add to the venue from the "Add building item" dropdown.
// w × h are in metres. 'shape' tells the plot how to draw it.

export const ITEM_TYPES = [
  { id: 'pillar', label: 'Pillar', w: 0.8, h: 0.8, shape: 'rect', fill: '#1B2430', stroke: '#1B2430', blocks: true },
  { id: 'door', label: 'Door', w: 1.8, h: 0.3, shape: 'door', fill: 'none', stroke: '#3C4757', blocks: false },
  { id: 'power13', label: 'Power 13A', w: 0.5, h: 0.5, shape: 'circle', fill: '#FFFFFF', stroke: '#3C4757', blocks: false },
  { id: 'power3p', label: 'Power 3-phase', w: 0.6, h: 0.6, shape: 'rect', fill: '#C4320A', stroke: '#C4320A', blocks: false },
  { id: 'smoke', label: 'Smoke detector', w: 0.5, h: 0.5, shape: 'smoke', fill: '#FFFFFF', stroke: '#B42318', blocks: false },
  { id: 'console', label: 'Console area', w: 6, h: 3, shape: 'area', fill: '#E8EFFC', stroke: '#1F5FD6', blocks: true },
  { id: 'foyer', label: 'Foyer', w: 10, h: 4, shape: 'area', fill: '#FBF6EA', stroke: '#B54708', blocks: false },
  { id: 'riser', label: 'Riser', w: 4, h: 2, shape: 'rect', fill: '#F1F3F6', stroke: '#1B2430', blocks: true },
  { id: 'label', label: 'Text label', w: 3, h: 0.8, shape: 'text', fill: 'none', stroke: 'none', blocks: false },
];

export const itemType = (id) => ITEM_TYPES.find((t) => t.id === id) || ITEM_TYPES[0];

// Size of an item after rotation (only 90° steps are allowed).
export function itemBox(item) {
  const turned = item.rot % 180 !== 0;
  return { w: turned ? item.h : item.w, h: turned ? item.w : item.h };
}
