// Number box you can type into freely (clear it, type 12, etc.).
// - The value is applied when you finish: Enter, Tab / tapping away, the ▾ list or the arrow keys.
//   (Not on every keystroke: typing "12" over "8" never applies "1" on the way, and it is one undo step.)
// - If you leave the box with something invalid, it goes back to the last good value.
// - Optional `presets`: a ▾ list of common values; you can still type any value.
import { useEffect, useRef, useState } from 'react';

export default function NumInput({ value, onChange, min, max, step, presets, className = '', type: _type, ...rest }) {
  const [text, setText] = useState(value === undefined || value === null ? '' : String(value));
  const [focus, setFocus] = useState(false);
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  // Follow outside changes (undo, another panel) while not typing.
  useEffect(() => { if (!focus) setText(value === undefined || value === null ? '' : String(value)); }, [value, focus]);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  const lo = min === undefined || min === '' ? -Infinity : Number(min);
  const hi = max === undefined || max === '' ? Infinity : Number(max);
  const ok = (t) => t.trim() !== '' && Number.isFinite(Number(t)) && Number(t) >= lo && Number(t) <= hi;
  const send = (t) => onChange && onChange({ target: { value: String(t) }, currentTarget: { value: String(t) } });

  const onType = (e) => {
    const t = e.target.value.replace(',', '.');
    if (!/^-?\d*\.?\d*$/.test(t)) return; // numbers only
    setText(t);
  };
  const onBlur = () => {
    setFocus(false);
    if (!ok(text)) { setText(value === undefined || value === null ? '' : String(value)); return; }
    if (String(Number(text)) !== String(Number(value))) send(text);
  };
  const pick = (p) => { setText(String(p)); send(p); setOpen(false); };

  const list = (presets || []).filter((p) => p >= lo && p <= hi);
  return (
    <span className={'numin' + (list.length ? ' has-list' : '')} ref={box}>
      <input
        {...rest}
        className={className}
        type="text"
        inputMode={step && String(step).includes('.') ? 'decimal' : 'numeric'}
        value={text}
        onChange={onType}
        onFocus={(e) => { setFocus(true); e.target.select(); }}
        onBlur={onBlur}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const s = Number(step) || 1;
            const n = Math.min(hi, Math.max(lo, Math.round(((Number(text) || 0) + (e.key === 'ArrowUp' ? s : -s)) * 1000) / 1000));
            setText(String(n)); send(n);
          }
        }}
      />
      {list.length > 0 && (
        <>
          <button type="button" className="numin-btn" aria-label="Common values" tabIndex={-1} onClick={() => setOpen((o) => !o)}>▾</button>
          {open && (
            <ul className="numin-list" role="listbox">
              {list.map((p) => <li key={p}><button type="button" className={Number(text) === p ? 'on' : ''} onClick={() => pick(p)}>{p}</button></li>)}
            </ul>
          )}
        </>
      )}
    </span>
  );
}
