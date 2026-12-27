// App settings (this device): theme, units, grid, 3D quality.
// Saved in the browser; every part of the app that uses them updates at once.
import { useSyncExternalStore } from 'react';

const KEY = 'oneplot:settings';
export const DEFAULT_SETTINGS = {
  theme: 'light', // 'light' | 'dark'
  stageUnits: 'm', // how stage sizes are typed: 'm' | 'ft' (the plot shows both)
  grid: { show: true, size: 1, snap: false },
  quality3d: null, // null = automatic (Smooth on phones / tablets, Best on computers)
  dims: true, // size lines on the stage and LED walls
  aimDots: true, // SHOW LIGHT: show the aim points you drag to point lights
  smart: true, // smart items: things go where they belong and turn the right way by themselves
  keys: {}, // your own keyboard shortcuts (action id → list of key combinations)
};

const read = () => {
  try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); return { ...DEFAULT_SETTINGS, ...s, grid: { ...DEFAULT_SETTINGS.grid, ...(s.grid || {}) } }; } catch { return DEFAULT_SETTINGS; }
};
let current = read();
const subs = new Set();
export const getSettings = () => current;
export function setSettings(patch) {
  current = { ...current, ...patch, grid: { ...current.grid, ...(patch.grid || {}) } };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* ignore */ }
  applyTheme();
  subs.forEach((f) => f());
}
export function useSettings() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, getSettings, getSettings);
}
export function applyTheme() {
  if (typeof document !== 'undefined') document.documentElement.dataset.theme = current.theme;
}
applyTheme();

// metres ↔ feet (stage sizes)
export const M_PER_FT = 0.3048;
export const toFt = (m) => Math.round((m / M_PER_FT) * 10) / 10;
export const fromFt = (ft) => Math.round(ft * M_PER_FT * 100) / 100;
export const mFt = (m) => `${Math.round(m * 100) / 100} m / ${toFt(m)} ft`;
