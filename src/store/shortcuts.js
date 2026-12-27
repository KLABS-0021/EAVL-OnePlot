// Keyboard shortcuts. Every action has default keys; you can change them in the OnePlot menu →
// Keyboard shortcuts. Your own keys are saved on this device (Settings), so each person can have their own.
import { getSettings, setSettings } from './settings.js';

export const ACTIONS = [
  ['Departments', [
    ['venue', 'Venue', ['V']], ['dept1', 'Overview', ['1']], ['dept2', 'LX', ['2']], ['dept3', 'SX (sound)', ['3']], ['dept4', 'LED / Video', ['4']], ['dept5', 'Pixel (LED tape)', ['5']], ['dept6', 'Utilities', ['6']],
    ['toggle3d', 'Switch 2D / 3D', ['T']],
  ]],
  ['Editing', [
    ['undo', 'Undo', ['Ctrl+Z']], ['redo', 'Redo', ['Ctrl+Y', 'Ctrl+Shift+Z']], ['copy', 'Copy', ['Ctrl+C']], ['paste', 'Paste', ['Ctrl+V']],
    ['duplicate', 'Duplicate', ['Ctrl+D']], ['delete', 'Delete', ['Delete', 'Backspace']], ['selectAll', 'Select everything in this department', ['Ctrl+A']],
  ]],
  ['Groups & grid', [['group', 'Group', ['Ctrl+G']], ['ungroup', 'Ungroup', ['Ctrl+Shift+G']], ['grid', 'Grid on / off', ['G']]]],
  ['View', [['fit', 'Fit the room to the screen', ['0']], ['zoomIn', 'Zoom in (2D)', ['+', '=']], ['zoomOut', 'Zoom out (2D)', ['-']], ['focus', 'Focus on the selected item (3D)', ['F']], ['bird', "Bird's-eye view of the whole room (3D)", ['O']], ['library', 'Library: add any item', ['L']]]],
  ['3D tools', [['toolMove', 'Move', ['M']], ['toolRotate', 'Rotate', ['R']], ['toolHeight', 'Height', ['H']], ['toolScale', 'Scale', ['S']], ['aim', 'Aim the selected lights at one spot', ['A']]]],
  ['Files', [['command', 'Command bar', ['Ctrl+K']], ['present', 'Present (full-screen show)', ['P']], ['save', 'Save the project as a file', ['Ctrl+S']], ['export', 'Export (PDF / PNG)', ['Ctrl+P']], ['help', 'Keyboard shortcuts list', ['?']]]],
];

// Shortcuts that are part of how things work and can't be changed (shown in the list for reference)
export const FIXED = [
  ['Arrow keys', 'Nudge 0.1 m (or one grid step with snap on)'], ['Shift+arrows', 'Nudge 1 m'], ['Esc', 'Deselect / cancel / stop walking'],
  ['Enter', 'Finish a cable run'], ['Shift+click', 'Add to / remove from the selection'], ['Alt+click', 'Pick one light inside a group'],
  ['Double-click a light', 'Set its DMX address'], ['Right-click / long-press', 'Item menu'], ['Space+drag', 'Pan the 2D plan'],
  ['Shift+scroll / Ctrl+scroll', 'Pan the 2D plan'], ['Shift+Ctrl+scroll', 'Zoom the 2D plan'], ['W A S D', '3D walk (Shift = faster)'],
];

const ALL = ACTIONS.flatMap(([, list]) => list);
export const actionLabel = (id) => (ALL.find((a) => a[0] === id) || [id, id])[1];
export const defaultKeys = (id) => (ALL.find((a) => a[0] === id) || [, , []])[2];

/** The keys for every action: your own where you changed them, otherwise the defaults. */
export function currentKeys() {
  const mine = getSettings().keys || {};
  return Object.fromEntries(ALL.map(([id, , def]) => [id, Array.isArray(mine[id]) ? mine[id] : def]));
}

const NAMED = { ' ': 'Space', Escape: 'Esc', Del: 'Delete' };
/** The key combination of a key press, written like "Ctrl+Shift+G". Plain modifier presses give ''. */
export function comboOf(e) {
  if (['Control', 'Meta', 'Shift', 'Alt', 'AltGraph', 'CapsLock'].includes(e.key)) return '';
  let k = NAMED[e.key] || e.key;
  const letter = /^[a-z]$/i.test(k);
  if (letter) k = k.toUpperCase();
  const parts = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  // Shift is part of the symbol for keys like ? and +, so it is only written for letters, numbers and named keys
  if (e.shiftKey && (letter || k.length > 1 || /^[0-9]$/.test(k))) parts.push('Shift');
  parts.push(k);
  return parts.join('+');
}

/** Which action this key press is (or null). */
export function actionFor(e, keys = currentKeys()) {
  const c = comboOf(e);
  if (!c) return null;
  for (const id in keys) if (keys[id].includes(c)) return id;
  return null;
}

/** Another action that already uses this combination. */
export function conflictFor(combo, exceptId, keys = currentKeys()) {
  for (const id in keys) if (id !== exceptId && keys[id].includes(combo)) return id;
  return null;
}

/** Give an action new keys. Taking keys from another action removes them there. */
export function setActionKeys(id, combos) {
  const keys = currentKeys();
  const mine = { ...(getSettings().keys || {}) };
  combos.forEach((c) => { const other = conflictFor(c, id, keys); if (other) mine[other] = keys[other].filter((x) => x !== c); });
  mine[id] = combos;
  setSettings({ keys: mine });
}
export function resetActionKeys(id) { const mine = { ...(getSettings().keys || {}) }; delete mine[id]; setSettings({ keys: mine }); }
export function resetAllKeys() { setSettings({ keys: {} }); }
export const isChanged = (id) => Array.isArray((getSettings().keys || {})[id]);
