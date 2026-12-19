// Dialogs float over the page, outside the Lab's glass panels, so they keep their own light look
// (inside a dark glass panel they picked up light text on a white card).
import { createPortal } from 'react-dom';

export default function Backdrop({ children, ...props }) {
  const el = <div className="backdrop" {...props}>{children}</div>;
  return typeof document !== 'undefined' ? createPortal(el, document.body) : el;
}
