// OnePlot Lab: the command bar at the top. Type what you want ("presets", "dmx patch", "show light",
// "LED test pattern", a look's name…) and press Enter. It runs the same actions as the buttons.
import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react';

function score(a, words) {
  const hay = (a.label + ' ' + (a.keywords || '') + ' ' + (a.group || '')).toLowerCase();
  const label = a.label.toLowerCase();
  let s = 0;
  for (const w of words) {
    const i = hay.indexOf(w);
    if (i < 0) return -1;
    s += i === 0 ? 3 : hay[i - 1] === ' ' ? 2 : 1;
    if (label.includes(w)) s += 3; // words in the name count most
  }
  return s;
}

const CommandBar = forwardRef(function CommandBar({ actions, parse, onSheet }, ref) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const input = useRef(null);
  useImperativeHandle(ref, () => ({ focus: () => { input.current?.focus(); input.current?.select(); setOpen(true); } }));

  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const usable = actions.filter((a) => !a.hidden);
    if (!words.length) return usable.filter((a) => a.top).slice(0, 7);
    const typed = parse ? parse(q) : null; // "add 6 beams on front truss" → a ready action at the top
    const found = usable.map((a) => [a, score(a, words)]).filter(([, s]) => s >= 0).sort((x, y) => y[1] - x[1]).map(([a]) => a);
    return (typed ? [typed, ...found] : found).slice(0, 7);
  }, [q, actions, parse]);

  const run = (a) => {
    if (!a || a.disabled) return;
    setQ(''); setOpen(false); input.current?.blur();
    a.run();
  };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(list.length - 1, h + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); run(list[hi]); }
    else if (e.key === 'Escape') { e.preventDefault(); setQ(''); setOpen(false); input.current?.blur(); }
  };

  return (
    <div className={'lab-cmd glass' + (open ? ' open' : '')}>
      <label className="lab-cmd-row">
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M12 12l4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        <input
          ref={input} value={q} placeholder="Type a command… e.g. light presets, DMX patch, test pattern"
          aria-label="Command" aria-expanded={open} aria-controls="lab-cmd-list" role="combobox" aria-autocomplete="list"
          onChange={(e) => { setQ(e.target.value); setHi(0); setOpen(true); }}
          onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} onKeyDown={onKey}
        />
        <kbd>Ctrl K</kbd>
      </label>
      {open && list.length > 0 && (
        <ul id="lab-cmd-list" role="listbox" className="lab-cmd-list">
          {list.map((a, i) => (
            <li key={a.id} role="option" aria-selected={i === hi} aria-disabled={!!a.disabled}
              className={(i === hi ? 'hi' : '') + (a.disabled ? ' off' : '')}
              onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); run(a); }}>
              <span>{a.label}</span>{a.group && <small>{a.group}</small>}
            </li>
          ))}
        </ul>
      )}
      {open && q && !list.length && <div className="lab-cmd-none">No command for “{q}”. Try: “add 6 beams on front truss”, “house 50”, presets, export.</div>}
      {open && onSheet && <button className="lab-cmd-sheet" onMouseDown={(e) => { e.preventDefault(); setOpen(false); input.current?.blur(); onSheet(); }}>Command sheet: what you can type →</button>}
    </div>
  );
});
export default CommandBar;
