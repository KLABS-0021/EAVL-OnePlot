import { COMMAND_SHEET } from '../model/commands.js';
// The OnePlot menu (click the logo): Settings, Keyboard shortcuts, About.
import { useEffect, useRef, useState } from 'react';
import { useSettings, setSettings } from '../store/settings.js';
import { ACTIONS, FIXED, currentKeys, comboOf, conflictFor, setActionKeys, resetActionKeys, resetAllKeys, isChanged, actionLabel, defaultKeys } from '../store/shortcuts.js';
import Backdrop from './Backdrop.jsx';

export const APP_VERSION = '0.9.5 Lab 10';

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
          <button role="menuitem" onClick={pick('commands')}>✨ Command sheet<span>Ctrl K</span></button>
          <button role="menuitem" onClick={pick('shortcuts')}>⌨ Keyboard shortcuts<span>?</span></button>
          <button role="menuitem" onClick={pick('about')}>ⓘ About OnePlot</button>
        </div>
      )}
      {openDialog === 'settings' && <SettingsDialog onClose={() => setOpenDialog(null)} />}
      {openDialog === 'shortcuts' && <ShortcutsDialog onClose={() => setOpenDialog(null)} />}
      {openDialog === 'about' && <AboutDialog onClose={() => setOpenDialog(null)} />}
      {openDialog === 'commands' && <CommandSheet onClose={() => setOpenDialog(null)} />}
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
    <Backdrop onMouseDown={onClose}>
      <div className={'dialog' + (wide ? ' wide' : '')} role="dialog" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        {children}
        <div className="dialog-actions"><button className="btn primary" onClick={onClose}>Done</button></div>
      </div>
    </Backdrop>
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
        <div className="set-row"><span>Smart items<small>Things go where they belong and face the right way on their own</small></span><Seg label="Smart items" value={s.smart !== false} options={[[true, 'On'], [false, 'Off']]} onChange={(smart) => setSettings({ smart })} /></div>
        <div className="set-row"><span>Size lines<small>Width, depth and height on stages and LED walls</small></span><Seg label="Size lines" value={s.dims} options={[[true, 'Show'], [false, 'Hide']]} onChange={(dims) => setSettings({ dims })} /></div>
        <div className="set-row"><span>3D quality</span><Seg label="3D quality" value={s.quality3d} options={[[null, 'Auto'], ['smooth', 'Smooth'], ['best', 'Best']]} onChange={(quality3d) => setSettings({ quality3d })} /></div>
      </div>
      <p className="muted small">Settings are saved on this device.</p>
    </Shell>
  );
}

// Keyboard shortcuts: tap Change, press the new keys. Keys already used elsewhere ask before moving.
export function ShortcutsDialog({ onClose }) {
  useSettings(); // redraw when keys change
  const keys = currentKeys();
  const [capture, setCapture] = useState(null); // action id waiting for keys
  const [clash, setClash] = useState(null); // { id, combo, other }
  useEffect(() => {
    if (!capture) return undefined;
    const onKey = (e) => {
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') { setCapture(null); return; }
      const combo = comboOf(e);
      if (!combo) return; // only a modifier so far
      const other = conflictFor(combo, capture);
      if (other) setClash({ id: capture, combo, other });
      else setActionKeys(capture, [combo]);
      setCapture(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [capture]);
  return (
    <Shell title="Keyboard shortcuts" onClose={() => { if (!capture) onClose(); }} wide>
      <p className="muted small">Tap <b>Change</b>, then press the keys you want. On a Mac, Ctrl means ⌘ Command. Your shortcuts are saved on this device.</p>
      {clash && (
        <div className="sc-clash" role="alert">
          <b>{clash.combo}</b> is already used for “{actionLabel(clash.other)}”. Use it for “{actionLabel(clash.id)}” instead?
          <div className="pair">
            <button className="btn small primary" onClick={() => { setActionKeys(clash.id, [clash.combo]); setClash(null); }}>Yes, move it</button>
            <button className="btn small" onClick={() => setClash(null)}>Keep as it is</button>
          </div>
        </div>
      )}
      <div className="shortcuts">
        {ACTIONS.map(([group, list]) => (
          <section key={group}>
            <h4>{group}</h4>
            {list.map(([id, label]) => (
              <div key={id} className={'sc-row edit' + (capture === id ? ' capturing' : '')}>
                <span className="sc-keys">{capture === id ? <kbd className="wait">Press keys… (Esc = cancel)</kbd> : keys[id].length ? keys[id].map((k) => <kbd key={k}>{k}</kbd>) : <span className="muted small">none</span>}</span>
                <span className="grow">{label}</span>
                <button className="linkbtn" onClick={() => { setClash(null); setCapture(capture === id ? null : id); }}>{capture === id ? 'Cancel' : 'Change'}</button>
                {isChanged(id) && <button className="linkbtn" title={`Back to ${defaultKeys(id).join(' / ')}`} onClick={() => resetActionKeys(id)}>Reset</button>}
              </div>
            ))}
          </section>
        ))}
        <section>
          <h4>Mouse & fixed keys</h4>
          {FIXED.map(([k, what]) => <div key={k} className="sc-row"><kbd>{k}</kbd><span>{what}</span></div>)}
        </section>
      </div>
      <button className="linkbtn" onClick={() => { resetAllKeys(); setClash(null); }}>Reset all shortcuts to default</button>
    </Shell>
  );
}

function AboutDialog({ onClose }) {
  return (
    <Shell title="About OnePlot" onClose={onClose}>
      <div className="about">
        <div className="about-logo"><OnePlotMark size={44} /><div><b>OnePlot Lab</b><span>One venue plot for lighting, sound and LED</span></div></div>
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

// The command sheet: what you can type in the command bar (Ctrl K), with examples.
function CommandSheet({ onClose }) {
  return (
    <Shell title="Command sheet" onClose={onClose} wide>
      <p className="muted">Press <kbd>Ctrl K</kbd> (or click the command bar at the top) and type in plain words. If you leave something out, OnePlot guesses and shows what it guessed before you press Enter.</p>
      <div className="cmd-sheet">
        {COMMAND_SHEET.map(([group, rows]) => (
          <section key={group}>
            <h4>{group}</h4>
            <table><tbody>{rows.map(([ex, what]) => <tr key={ex}><td><code>{ex}</code></td><td>{what}</td></tr>)}</tbody></table>
          </section>
        ))}
      </div>
    </Shell>
  );
}
