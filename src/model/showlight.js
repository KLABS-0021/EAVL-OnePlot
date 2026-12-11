// SHOW LIGHT: a simple 2D "demo" of where each light points.
// Each light gets a colour, intensity, beam width, gobo and an aim point on the floor.
// Saved looks keep all of that; movements animate the aim points (not saved, just for showing).

export const TRIM = 6; // assumed hanging height (m) used to size the spot on the floor

// Default beam width (degrees) by fixture type.
export const DEFAULT_WIDTH = {
  'Moving Head Beam': 4, 'Moving Head Spot': 18, 'Moving Head Hybrid': 10, 'Moving Head Wash': 25,
  'Moving Head Profile': 22, PAR: 30, Strobe: 60, Blinder: 60, 'LED Bar': 25, Followspot: 8, 'Haze / Smoke / Effect': 40,
};

export const SWATCHES = [
  { name: 'Open white', hex: '#FFFFFF' }, { name: 'Warm white', hex: '#FFD8A0' }, { name: 'Red', hex: '#FF2020' },
  { name: 'Amber', hex: '#FF9A1F' }, { name: 'Yellow', hex: '#FFE433' }, { name: 'Green', hex: '#21E05A' },
  { name: 'Cyan', hex: '#1FE3FF' }, { name: 'Blue', hex: '#2D5BFF' }, { name: 'Congo', hex: '#5B2DFF' },
  { name: 'Magenta', hex: '#FF2BD6' }, { name: 'Pink', hex: '#FF7AB8' }, { name: 'UV', hex: '#7B2BFF' },
];

export const GOBOS = [
  { id: 'open', label: 'Open' }, { id: 'dots', label: 'Dots' }, { id: 'breakup', label: 'Breakup' }, { id: 'stripes', label: 'Stripes' },
];

export const MOVES = [
  { id: 'none', label: 'Still' }, { id: 'sweep', label: 'Sweep ↔' }, { id: 'circle', label: 'Circle' },
  { id: 'fan', label: 'Fan in / out' }, { id: 'ballyhoo', label: 'Ballyhoo' },
];

export function emptyShow() {
  return { on: false, state: {}, looks: [], move: { type: 'none', speed: 1, size: 3 }, current: null };
}

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

// Full beam settings for one light (defaults filled in).
export function beamOf(f, state, venue) {
  const s = (state && state[f.key]) || {};
  const p = f.placed || { x: 0, y: 0 };
  const ax = s.ax !== undefined ? s.ax : p.x;
  const ay = s.ay !== undefined ? s.ay : clamp(Math.max(p.y, 0) + 5, 0.5, Math.max(1, (venue ? venue.length : 20) - 0.5));
  return {
    color: s.color || '#FFFFFF',
    intensity: s.intensity !== undefined ? Number(s.intensity) : 100,
    width: s.width !== undefined ? Number(s.width) : (DEFAULT_WIDTH[f.type] || 20),
    gobo: s.gobo || 'open',
    ax, ay,
  };
}

// Radius of the spot on the floor (m), from the beam width and the 3D throw distance.
export function spotRadius(fx, fy, ax, ay, widthDeg) {
  const d = Math.hypot(ax - fx, ay - fy);
  const throwM = Math.hypot(d, TRIM);
  return Math.max(0.2, throwM * Math.tan(((widthDeg / 2) * Math.PI) / 180));
}

// Where the aim point is at time t (seconds) for a movement.
// i = index of the light, n = how many lights, c = centre of all aim points.
export function moveAim(move, t, i, n, base, c) {
  const size = Number(move.size) || 3, w = (Number(move.speed) || 1) * 1.2;
  switch (move.type) {
    case 'sweep':
      return { x: base.x + size * Math.sin(t * w), y: base.y };
    case 'circle':
      return { x: base.x + size * Math.cos(t * w), y: base.y + size * Math.sin(t * w) };
    case 'fan': {
      const k = 1 + 0.75 * Math.sin(t * w); // 0.25 .. 1.75 times the spread
      const off = n > 1 ? 0 : size * Math.sin(t * w) * 0.5;
      return { x: c.x + (base.x - c.x) * k + off, y: c.y + (base.y - c.y) * k };
    }
    case 'ballyhoo': {
      const a = i * 2.17 + 0.5, b = i * 5.31 + 1.3;
      return {
        x: base.x + size * (0.65 * Math.sin(t * w * 0.9 + a) + 0.35 * Math.sin(t * w * 1.7 + b)),
        y: base.y + size * (0.65 * Math.cos(t * w * 0.7 + b) + 0.35 * Math.sin(t * w * 1.3 + a)),
      };
    }
    default:
      return base;
  }
}
