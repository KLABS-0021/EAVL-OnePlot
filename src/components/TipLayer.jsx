// OnePlot Lab: hover any button to see what it does — a small glass card instead of the browser's plain tooltip.
// It reads the button's title (or data-tip). A key in brackets at the end, e.g. "(P)", shows as a key cap.
import { useEffect, useRef, useState } from 'react';

export default function TipLayer() {
  const [tip, setTip] = useState(null);
  const cur = useRef({ el: null, timer: 0 });
  useEffect(() => {
    const restore = () => {
      const { el, timer } = cur.current;
      clearTimeout(timer);
      if (el && el.dataset.tipHold !== undefined) { el.setAttribute('title', el.dataset.tipHold); delete el.dataset.tipHold; }
      cur.current = { el: null, timer: 0 };
      setTip(null);
    };
    const over = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      const el = e.target.closest && e.target.closest('[title], [data-tip]');
      if (!el || el === cur.current.el) return;
      restore();
      const text = el.getAttribute('title') || el.dataset.tip;
      if (!text) return;
      if (el.hasAttribute('title')) { el.dataset.tipHold = text; el.removeAttribute('title'); } // no double tooltip
      const timer = setTimeout(() => {
        if (!el.isConnected) return;
        const r = el.getBoundingClientRect();
        const m = text.match(/^(.*?)\s*\(([^()]{1,10})\)\s*$/);
        const below = r.bottom + 90 < window.innerHeight;
        setTip({ text: m ? m[1] : text, key: m ? m[2] : '', x: Math.min(window.innerWidth - 150, Math.max(150, r.left + r.width / 2)), y: below ? r.bottom + 8 : r.top - 8, below });
      }, 380);
      cur.current = { el, timer };
    };
    const out = (e) => { const el = cur.current.el; if (el && (!e.relatedTarget || !el.contains(e.relatedTarget))) restore(); };
    document.addEventListener('pointerover', over);
    document.addEventListener('pointerout', out);
    document.addEventListener('pointerdown', restore, true);
    return () => { restore(); document.removeEventListener('pointerover', over); document.removeEventListener('pointerout', out); document.removeEventListener('pointerdown', restore, true); };
  }, []);
  if (!tip) return null;
  return (
    <div className={'lab-tip glass' + (tip.below ? '' : ' up')} role="tooltip" style={{ left: tip.x, top: tip.y }}>
      <span>{tip.text}</span>{tip.key && <kbd>{tip.key}</kbd>}
    </div>
  );
}
