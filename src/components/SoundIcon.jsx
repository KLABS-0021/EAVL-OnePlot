// Sound symbols (top view). Speakers face +y ("down" the plot) before rotation, so aim 0 = towards the audience.
const F = '#CCFBEF', S = '#0E7466';

export function SpeakerShape({ type }) {
  const st = { fill: F, stroke: S, strokeWidth: 0.06 };
  switch (type) {
    case 'Line array':
      return <g><rect x={-0.6} y={-0.25} width={1.2} height={0.5} {...st} /><path d="M-0.6 0.25H0.6" stroke={S} strokeWidth={0.14} /></g>;
    case 'Subwoofer':
      return <g><rect x={-0.45} y={-0.4} width={0.9} height={0.8} {...st} /><circle r={0.22} fill="none" stroke={S} strokeWidth={0.06} /></g>;
    case 'Wedge monitor':
      return <path d="M-0.4 -0.15L0.4 -0.15L0.3 0.3L-0.3 0.3Z" {...st} />;
    case 'Delay':
      return <g><path d="M-0.3 -0.3L0.3 -0.3L0.45 0.3L-0.45 0.3Z" {...st} /><path d="M-0.15 -0.05H0.15" stroke={S} strokeWidth={0.06} /></g>;
    default: // tops, fills
      return <path d="M-0.3 -0.3L0.3 -0.3L0.45 0.3L-0.45 0.3Z" {...st} />;
  }
}

export function KindShape({ kind, micType }) {
  const st = { fill: '#FFFFFF', stroke: S, strokeWidth: 0.05 };
  switch (kind) {
    case 'mic':
      return micType && micType !== 'Wired'
        ? <g><circle r={0.17} {...st} /><path d="M-0.28 -0.2A0.35 0.35 0 0 1 0.28 -0.2" fill="none" stroke={S} strokeWidth={0.04} /></g>
        : <g><circle r={0.17} {...st} /><path d="M0 0.17V0.4" stroke={S} strokeWidth={0.05} /></g>;
    case 'console':
      return <g><rect x={-0.8} y={-0.45} width={1.6} height={0.9} fill={F} stroke={S} strokeWidth={0.06} /><path d="M-0.6 -0.25V0.25M-0.35 -0.25V0.25M-0.1 -0.25V0.25M0.15 -0.25V0.25M0.4 -0.25V0.25" stroke={S} strokeWidth={0.04} /></g>;
    case 'stagebox':
      return <g><rect x={-0.3} y={-0.2} width={0.6} height={0.4} fill={F} stroke={S} strokeWidth={0.05} /><path d="M-0.18 0H-0.12M-0.03 0H0.03M0.12 0H0.18" stroke={S} strokeWidth={0.08} /></g>;
    case 'amp':
      return <g><rect x={-0.35} y={-0.35} width={0.7} height={0.7} fill={F} stroke={S} strokeWidth={0.06} /><path d="M-0.2 -0.15H0.2M-0.2 0H0.2M-0.2 0.15H0.2" stroke={S} strokeWidth={0.04} /></g>;
    default:
      return <circle r={0.2} {...st} />;
  }
}

export function SpeakerIcon({ type, size = 20 }) {
  return <svg width={size} height={size} viewBox="-0.7 -0.7 1.4 1.4" aria-hidden="true" style={{ display: 'block' }}><SpeakerShape type={type} /></svg>;
}

export function KindIcon({ kind, size = 20 }) {
  return <svg width={size} height={size} viewBox="-0.9 -0.9 1.8 1.8" aria-hidden="true" style={{ display: 'block' }}><KindShape kind={kind} /></svg>;
}
