// Slider with a coloured fill that always matches its value (100% = full bar), the same on every browser.
export default function Range({ min = 0, max = 100, value, className = '', style, ...rest }) {
  const lo = Number(min), hi = Number(max), v = Number(value);
  const p = hi > lo ? Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100)) : 0;
  return <input type="range" className={'sl-range ' + className} min={min} max={max} value={value} style={{ ...style, '--p': `${p}%` }} {...rest} />;
}
