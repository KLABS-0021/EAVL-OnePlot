// The OnePlot menu (click the logo): Settings, Keyboard shortcuts, About.
import { useEffect, useRef, useState } from 'react';
import { useSettings, setSettings } from '../store/settings.js';

export const APP_VERSION = '0.7.0 beta';

export const SHORTCUTS = [
  ['Departments', [['V', 'Venue'], ['1', 'Overview'], ['2', 'LX'], ['3', 'SX (sound)'], ['4', 'LED / Video'], ['5', 'Utilities'], ['T', 'Switch 2D / 3D']]],
  ['Editing', [['Ctrl+Z', 'Undo'], ['Ctrl+Y  or  Ctrl+Shift+Z', 'Redo'], ['Ctrl+C / Ctrl+V', 'Copy / paste'], ['Ctrl+D', 'Duplicate'], ['Delete', 'Delete'], ['Ctrl+A', 'Select everything in this department'], ['Esc', 'Deselect / cancel']]],
  ['Selecting & groups', [['Shift+click', 'Add to / remove from the selection'], ['Alt+click', 'Pick one light inside a group'], ['Ctrl+G', 'Group'], ['Ctrl+Shift+G', 'Ungroup'], ['Double-click a light', 'Set its DMX address'], ['Right-click / long-press', 'Item menu']]],
  ['Moving', [['Arrow keys', 'Nudge 0.1 m (or one grid step with snap on)'], ['Shift+arrows', 'Nudge 1 m'], ['G', 'Grid on / off']]],
  ['2D view', [['0', 'Fit the room to the screen'], ['+  /  −', 'Zoom in / out'], ['Space+drag', 'Pan'], ['Shift+scroll', 'Pan left / right'], ['Ctrl+scroll', 'Pan up / down'], ['Shift+Ctrl+scroll', 'Zoom']]],
  ['3D view', [['M  R  H  S', 'Move · Rotate · Height · Scale'], ['F', 'Focus: lock the camera on the selected item (F or Esc to unlock)'], ['0', 'Fit the room to the screen'], ['W A S D', 'Walk (Shift = faster, Esc = stop)']]],
  ['Files', [['Ctrl+S', 'Save the project as a file'], ['Ctrl+P', 'Export (PDF / PNG)'], ['?', 'This list']]],
];

export function AppMenu({ open: openDialog, setOpen: setOpenDialog, children }) {
  const [menu, setMenu] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!menu) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setMenu(false); };
    document.addEventListener('pointerdown', close, true);
    return () => document.removeEventListener('pointerdown', close, true);
  }, [menu]);
  const pick = (d) => () => { setMenu(false); setOpenDialog(d); };
  return (
    <div className="app-menu" ref={ref}>
      <button className="app-menu-btn" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)} title="OnePlot menu">
        {children}<span className="caret" aria-hidden="true">▾</span>
      </button>
      {menu && (
        <div className="app-menu-list" role="menu">
          <button role="menuitem" onClick={pick('settings')}>⚙ Settings</button>
          <button role="menuitem" onClick={pick('shortcuts')}>⌨ Keyboard shortcuts<span>?</span></button>
          <button role="menuitem" onClick={pick('about')}>ⓘ About OnePlot</button>
        </div>
      )}
      {openDialog === 'settings' && <SettingsDialog onClose={() => setOpenDialog(null)} />}
      {openDialog === 'shortcuts' && <ShortcutsDialog onClose={() => setOpenDialog(null)} />}
      {openDialog === 'about' && <AboutDialog onClose={() => setOpenDialog(null)} />}
    </div>
  );
}

function Shell({ title, onClose, children, wide }) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="backdrop" onMouseDown={onClose}>
      <div className={'dialog' + (wide ? ' wide' : '')} role="dialog" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        {children}
        <div className="dialog-actions"><button className="btn primary" onClick={onClose}>Done</button></div>
      </div>
    </div>
  );
}

function Seg({ value, options, onChange, label }) {
  return (
    <div className="seg settings-seg" role="group" aria-label={label}>
      {options.map(([v, l]) => <button key={String(v)} className={value === v ? 'on' : ''} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}

function SettingsDialog({ onClose }) {
  const s = useSettings();
  return (
    <Shell title="Settings" onClose={onClose}>
      <div className="settings">
        <div className="set-row"><span>Appearance</span><Seg label="Appearance" value={s.theme} options={[['light', '☀ Light'], ['dark', '☾ Dark']]} onChange={(theme) => setSettings({ theme })} /></div>
        <div className="set-row"><span>Type stage sizes in<small>The plot always shows both</small></span><Seg label="Stage units" value={s.stageUnits} options={[['m', 'Metres'], ['ft', 'Feet']]} onChange={(stageUnits) => setSettings({ stageUnits })} /></div>
        <div className="set-row"><span>Grid</span><Seg label="Grid" value={s.grid.show} options={[[true, 'Show'], [false, 'Hide']]} onChange={(show) => setSettings({ grid: { show } })} /></div>
        <div className="set-row"><span>Grid size</span><Seg label="Grid size" value={s.grid.size} options={[[0.25, '0.25 m'], [0.5, '0.5 m'], [1, '1 m'], [2, '2 m']]} onChange={(size) => setSettings({ grid: { size } })} /></div>
        <div className="set-row"><span>Snap to grid<small>Items land on the grid when you move them</small></span><Seg label="Snap to grid" value={s.grid.snap} options={[[true, 'On'], [false, 'Off']]} onChange={(snap) => setSettings({ grid: { snap } })} /></div>
        <div className="set-row"><span>Size lines<small>Width, depth and height on stages and LED walls</small></span><Seg label="Size lines" value={s.dims} options={[[true, 'Show'], [false, 'Hide']]} onChange={(dims) => setSettings({ dims })} /></div>
        <div className="set-row"><span>3D quality</span><Seg label="3D quality" value={s.quality3d} options={[[null, 'Auto'], ['smooth', 'Smooth'], ['best', 'Best']]} onChange={(quality3d) => setSettings({ quality3d })} /></div>
      </div>
      <p className="muted small">Settings are saved on this device.</p>
    </Shell>
  );
}

export function ShortcutsDialog({ onClose }) {
  return (
    <Shell title="Keyboard shortcuts" onClose={onClose} wide>
      <p className="muted small">On a Mac, Ctrl means ⌘ Command.</p>
      <div className="shortcuts">
        {SHORTCUTS.map(([group, list]) => (
          <section key={group}>
            <h4>{group}</h4>
            {list.map(([k, what]) => <div key={k} className="sc-row"><kbd>{k}</kbd><span>{what}</span></div>)}
          </section>
        ))}
      </div>
    </Shell>
  );
}

function AboutDialog({ onClose }) {
  return (
    <Shell title="About OnePlot" onClose={onClose}>
      <div className="about">
        <div className="about-logo"><OnePlotMark size={44} /><div><b>OnePlot</b><span>One venue plot for lighting, sound and LED</span></div></div>
        <dl>
          <dt>Version</dt><dd>{APP_VERSION}</dd>
          <dt>Produced by</dt><dd>Kirox</dd>
          <dt>Works offline</dt><dd>Yes. Projects are saved on this device.</dd>
        </dl>
      </div>
    </Shell>
  );
}

export function OnePlotMark({ size = 22 }) {
  return <svg width={size} height={size} viewBox="0 0 22 22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="2" y="2" width="18" height="18" /><path d="M2 13h18M8 2v11" /></svg>;
}
