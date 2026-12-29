// Draws the plot for one department as a picture (for the PDF and PNG exports).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import PlotCanvas from '../components/PlotCanvas.jsx';
import { lookState } from '../model/showlight.js';
import { itemBox } from '../model/items.js';

const PAD = 3; // metres of space around the room

// Copy of the project with only the chosen department's equipment.
function forDept(dept, data) {
  const { project, fixtures } = data;
  const keep = (d) => dept === 'all' || dept === d;
  const p = {
    ...project,
    lx: keep('lx') ? project.lx : { ...project.lx, trusses: [] },
    // the sound plot has the audio cables, the utilities plot has every cable
    sound: dept === 'all' ? (project.util && project.util.show === false ? { ...project.sound, cables: [] } : project.sound)
      : dept === 'sound' ? { ...project.sound, cables: (project.sound.cables || []).filter((c) => (c.type || 'audio') === 'audio') }
        : { ...project.sound, items: [], cables: dept === 'util' ? project.sound.cables : [] },
    led: keep('led') ? project.led : { ...project.led, walls: [], screens: [] },
    util: dept === 'util' || (dept === 'all' && project.util && project.util.show !== false) ? project.util : { ...project.util, items: [] },
  };
  return { p, fx: keep('lx') ? fixtures : [] };
}

// The area to show (metres), fitted to a box with the given width/height ratio.
// Items outside the room (a foyer next door) are included too.
export function fitView(venue, ratio, items = [], points = []) {
  let x0 = 0, y0 = 0, x1 = venue.width, y1 = venue.length;
  items.forEach((it) => {
    const bx = itemBox(it), tw = bx.w, th = bx.h;
    x0 = Math.min(x0, it.x - tw / 2); x1 = Math.max(x1, it.x + tw / 2); y0 = Math.min(y0, it.y - th / 2); y1 = Math.max(y1, it.y + th / 2);
  });
  points.forEach((q) => { x0 = Math.min(x0, q.x - 0.5); x1 = Math.max(x1, q.x + 0.5); y0 = Math.min(y0, q.y - 0.5); y1 = Math.max(y1, q.y + 0.5); });
  const W = x1 - x0 + PAD * 2, L = y1 - y0 + PAD * 2;
  const w = Math.max(W, L / ratio);
  const h = w * ratio;
  return { x: x0 - PAD - (w - W) / 2, y: y0 - PAD - (h - L) / 2, w, h };
}

export function plotSvg(dept, data, view, px) {
  const { p: base, fx } = forDept(dept, data);
  // A saved SHOW LIGHT look: draw its beams.
  const look = data.showLook;
  const p = look ? { ...base, lx: { ...base.lx, show: { ...(base.lx.show || {}), on: true, state: lookState(look, fx), move: look.move } } } : base;
  const el = createElement(PlotCanvas, {
    showLight: !!look, showTime: null,
    project: p, seating: data.seating, fixtures: fx, patch: data.patch, sel: null, placing: null,
    soundLib: data.soundLib, delays: data.delays, ledLib: data.ledLib, cableDraft: null,
    showUtil: true, showPixel: dept === 'pixel' || dept === 'all',
    showCoverage: dept === 'sound' && p.sound.showCoverage,
    exportView: { ...view, px },
    onPlace() {}, onSelect() {}, onMove() {}, onCommit() {}, onCursor() {},
  });
  return renderToStaticMarkup(el);
}

// SVG text -> PNG data URL at the given pixel size.
export function svgToPng(svgText, w, h) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, w, h);
      g.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not draw the plot image.')); };
    img.src = url;
  });
}

// A plot picture for one department, ratio = height / width.
export async function plotPng(dept, data, ratio, px) {
  // things outside the room (a generator, a cable run to the foyer) are kept in the picture
  const { p } = forDept(dept, data);
  const outside = [...(p.util.items || []), ...(p.sound.cables || []).flatMap((c) => c.points || []), ...(dept === 'pixel' || dept === 'all' ? ((p.pixel && p.pixel.strips) || []).flatMap((s) => s.points) : [])];
  const view = fitView(data.project.venue, ratio, data.project.items || [], outside);
  const h = Math.round(px * ratio);
  return { url: await svgToPng(plotSvg(dept, data, view, px), px, h), view, w: px, h };
}

// Any image (webp, jpg, svg…) -> PNG data URL, max size, plus its width/height.
export function toPng(src, max = 800) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round((img.naturalWidth || img.width) * s));
      c.height = Math.max(1, Math.round((img.naturalHeight || img.height) * s));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve({ url: c.toDataURL('image/png'), w: c.width, h: c.height });
    };
    img.onerror = () => reject(new Error('Could not read that image.'));
    img.src = src;
  });
}
