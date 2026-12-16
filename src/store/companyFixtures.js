// Echelon AVL's own lights, added once to the fixture library.
// Photos are clean traced drawings (front view) made from the real units.
// Optics are typical values for this kind of light (correct them in the library).
// Weight / power are left blank until they are known. Pixel channel counts are typed in the library.
import beam350 from '../assets/fixtures/als-beam-350.svg?raw';
import beam230 from '../assets/fixtures/junpro-beam-230.svg?raw';
import k10 from '../assets/fixtures/als-k10-bee-eye.svg?raw';
import dotline from '../assets/fixtures/als-dotline.svg?raw';
import pixelLine from '../assets/fixtures/als-pixel-line-ip.svg?raw';

const svgUrl = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.trim());
const base = { desc: 'Company stock', weight: '', power: '', size: '' };

export const COMPANY_LX = [
  { ...base, id: 'eavl-als-beam-350', brand: 'ALS', model: 'Beam 350', type: 'Moving Head Hybrid', photo: svgUrl(beam350), optics: { style: 'single', zoom: [3, 40], prisms: [3, 8], modes: true }, modes: [{ name: '16CH', ch: 16 }, { name: '24CH', ch: 24 }] },
  { ...base, id: 'eavl-junpro-beam-230', brand: 'Jun Pro', model: 'Beam 230 7R', type: 'Moving Head Beam', photo: svgUrl(beam230), optics: { style: 'single', zoom: [1, 4], prisms: [8], modes: false }, modes: [{ name: '16CH (generic)', ch: 16 }] },
  { ...base, id: 'eavl-als-k10', brand: 'ALS', model: 'K10 Bee Eye', type: 'Moving Head Wash', photo: svgUrl(k10), optics: { style: 'beeye', zoom: [4, 60], prisms: [], modes: false }, modes: [{ name: '21CH', ch: 21 }] },
  { ...base, id: 'eavl-als-dotline', brand: 'ALS', model: 'Dotline', type: 'LED Bar', photo: svgUrl(dotline), optics: { style: 'cells', cells: 12, zoom: [4, 50], length: 1, tiltOnly: true }, desc: 'Company stock · 12-cell tilt bar · type the pixel channel count', modes: [{ name: 'Pixel (set CH)', ch: 1 }] },
  { ...base, id: 'eavl-als-pixel-line-ip', brand: 'ALS', model: 'Pixel Line IP', type: 'LED Bar', photo: svgUrl(pixelLine), optics: { style: 'strip', zoom: [120, 120], length: 1, tiltOnly: true }, desc: 'Company stock · outdoor batten · type the mode channel count', modes: [{ name: 'Mode 1 (set CH)', ch: 1 }] },
  // Placeholder until the real PAR photos arrive: used by the rig presets for uplights and front light.
  { ...base, id: 'eavl-generic-led-par', brand: 'Generic', model: 'LED PAR (placeholder)', type: 'PAR', desc: 'Placeholder · replace with the real PAR when its photo is uploaded', photo: "data:image/svg+xml;charset=utf-8,<svg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 100 100\'><rect x=\'14\' y=\'70\' width=\'72\' height=\'10\' rx=\'3\' fill=\'%233A3D44\'/><path d=\'M22 74 L30 30 M78 74 L70 30\' stroke=\'%233A3D44\' stroke-width=\'5\'/><rect x=\'18\' y=\'18\' width=\'64\' height=\'54\' rx=\'10\' fill=\'%2323252B\'/><circle cx=\'50\' cy=\'45\' r=\'22\' fill=\'%23101114\'/><g fill=\'%23C9D3E0\'><circle cx=\'50\' cy=\'45\' r=\'4\'/><circle cx=\'40\' cy=\'38\' r=\'4\'/><circle cx=\'60\' cy=\'38\' r=\'4\'/><circle cx=\'40\' cy=\'52\' r=\'4\'/><circle cx=\'60\' cy=\'52\' r=\'4\'/><circle cx=\'50\' cy=\'31\' r=\'4\'/><circle cx=\'50\' cy=\'59\' r=\'4\'/></g></svg>", optics: { style: 'single', zoom: [25, 40], prisms: [], modes: false }, modes: [{ name: '8CH', ch: 8 }] },
];
