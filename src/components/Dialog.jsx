// In-app "Are you sure?" dialog (browser pop-ups are blocked in some places).
// Usage: if (await askConfirm('Delete this?', 'Delete')) { ... }
import { useEffect, useState } from 'react';
import Backdrop from './Backdrop.jsx';

let show = null;
export const askConfirm = (message, okLabel = 'OK') => new Promise((resolve) => (show ? show({ message, okLabel, resolve }) : resolve(true)));

/** Say something that needs an OK (browser pop-ups are blocked inside Claude). */
export const tell = (message) => new Promise((resolve) => (show ? show({ message, okLabel: 'OK', only: true, resolve }) : resolve(true)));

export function DialogHost() {
  const [d, setD] = useState(null);
  useEffect(() => { show = setD; return () => { show = null; }; }, []);
  if (!d) return null;
  const close = (v) => { d.resolve(v); setD(null); };
  return (
    <Backdrop onMouseDown={() => close(false)}>
      <div className="dialog small" role="alertdialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        <p>{d.message}</p>
        <div className="dialog-actions">
          {!d.only && <button className="btn" onClick={() => close(false)}>Cancel</button>}
          <button className="btn primary" autoFocus onClick={() => close(true)}>{d.okLabel}</button>
        </div>
      </div>
    </Backdrop>
  );
}
