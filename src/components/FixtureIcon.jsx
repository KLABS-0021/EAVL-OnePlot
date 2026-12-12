// Fixture symbols: CAD-style outline filled with the type colour. Same size for every fixture.
import { TYPE_COLOR } from '../model/lx.js';

// Draws a symbol centred on (0,0), about 1 unit across. Used both in the plot (scaled to metres)
// and as small icons in lists.
export function SymbolShape({ type }) {
  const c = TYPE_COLOR[type] || '#999';
  const s = { fill: c, stroke: '#1B2430', strokeWidth: 0.08 };
  switch (type) {
    case 'Moving Head Beam':
      return <g><circle r={0.5} {...s} /><circle r={0.16} fill="#1B2430" /></g>;
    case 'Moving Head Spot':
      return <g><circle r={0.5} {...s} /><path d="M-0.5 0H0.5M0 -0.5V0.5" stroke="#1B2430" strokeWidth={0.08} /></g>;
    case 'Moving Head Wash':
      return <rect x={-0.5} y={-0.5} width={1} height={1} rx={0.22} {...s} />;
    case 'Moving Head Profile':
      return <g><circle r={0.5} {...s} /><path d="M-0.35 0.35L0.35 -0.35" stroke="#1B2430" strokeWidth={0.08} /></g>;
    case 'Moving Head Hybrid':
      return <g><circle r={0.5} {...s} /><path d="M-0.5 0H-0.2M0.2 0H0.5M0 -0.5V-0.2M0 0.2V0.5" stroke="#1B2430" strokeWidth={0.08} /><circle r={0.13} fill="#1B2430" /></g>;
    case 'PAR':
      return <circle r={0.34} {...s} />;
    case 'Strobe':
      return <rect x={-0.55} y={-0.28} width={1.1} height={0.56} {...s} />;
    case 'Blinder':
      return <g><rect x={-0.55} y={-0.32} width={1.1} height={0.64} {...s} /><path d="M0 -0.32V0.32" stroke="#1B2430" strokeWidth={0.08} /></g>;
    case 'LED Bar':
      return <rect x={-0.6} y={-0.15} width={1.2} height={0.3} {...s} />;
    case 'Followspot':
      return <g><path d="M-0.5 -0.3L0.5 -0.12V0.12L-0.5 0.3Z" {...s} /></g>;
    default:
      return <g><path d="M0 -0.5L0.5 0L0 0.5L-0.5 0Z" {...s} /></g>;
  }
}

export function FixtureIcon({ type, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="-0.65 -0.65 1.3 1.3" aria-hidden="true" style={{ display: 'block' }}>
      <SymbolShape type={type} />
    </svg>
  );
}
