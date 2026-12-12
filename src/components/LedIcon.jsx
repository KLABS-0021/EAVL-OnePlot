// Small LED panel icon and the default SHOW LED test pattern.
export function LedIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" style={{ display: 'block' }}>
      <rect x="2" y="4" width="16" height="12" fill="#EDE9FE" stroke="#7A5AF8" strokeWidth="1.4" />
      <path d="M7.3 4V16M12.7 4V16M2 10H18" stroke="#7A5AF8" strokeWidth="1" />
    </svg>
  );
}

// Test pattern drawn to any size (w × h in the parent's units): colour bars, a frame, crosshair and a label.
export function TestPattern({ w, h, label = 'EAVL OnePlot · TEST' }) {
  const bars = ['#FFFFFF', '#FFD60A', '#00E5FF', '#00E676', '#FF4081', '#FF1744', '#2962FF'];
  const bw = w / bars.length;
  return (
    <g>
      {bars.map((c, i) => <rect key={c} x={i * bw} y={0} width={bw + 0.001} height={h * 0.7} fill={c} />)}
      <rect x={0} y={h * 0.7} width={w} height={h * 0.3} fill="#111827" />
      <rect x={0} y={0} width={w} height={h} fill="none" stroke="#FFFFFF" strokeWidth={Math.min(w, h) * 0.015} />
      <path d={`M${w / 2} 0V${h}M0 ${h / 2}H${w}`} stroke="#111827" strokeWidth={Math.min(w, h) * 0.008} opacity="0.6" />
      <circle cx={w / 2} cy={h / 2} r={Math.min(w, h) * 0.3} fill="none" stroke="#111827" strokeWidth={Math.min(w, h) * 0.01} opacity="0.6" />
      <text x={w / 2} y={h * 0.88} fontSize={h * 0.11} fill="#FFFFFF" textAnchor="middle" fontWeight="700" fontFamily="Inter, sans-serif">{label}</text>
    </g>
  );
}
