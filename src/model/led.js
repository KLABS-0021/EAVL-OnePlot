// LED / Video logic: wall size and resolution from panels, strips of a second panel size, TVs.

export const LED_COLOR = '#7A5AF8';
export const TV_USES = ['DSM', 'Side screen', 'Confidence monitor', 'Prompter (presenter)', 'Other'];
export const TV_MOUNTS = ['Trolley', 'Floor wedge', 'Stand', 'Wall', 'Truss', 'Prompter stand'];
/** The usual stand for each kind of screen (you can still change it). */
export const tvMountFor = (use) => (use === 'Confidence monitor' ? 'Floor wedge' : use === 'Prompter (presenter)' ? 'Prompter stand' : 'Trolley');
export const STRIP_SIDES = [
  { id: 'left', label: 'Left' }, { id: 'right', label: 'Right' },
  { id: 'top', label: 'Top' }, { id: 'bottom', label: 'Bottom' },
];

export function emptyLed() {
  return { walls: [], screens: [], showLed: false, content: null };
}

const r2 = (n) => Math.round(n * 100) / 100;
export const panelPx = (mm, pitch) => Math.max(1, Math.round(Number(mm) / Number(pitch)));

/**
 * Work out a wall built from a main block (cols × rows of one panel) plus optional strips of another
 * panel on any side. Returns size in metres, pixels, panel counts, weight, power, warnings and the
 * front-view rectangles of every panel (metres, from the wall's top-left).
 */
export function wallSpec(wall, library) {
  const find = (id) => library.find((l) => l.id === id);
  const main = find(wall.libId);
  const warnings = [];
  if (!main) return { ok: false, widthM: 0, heightM: 0, pxW: 0, pxH: 0, panels: [], weight: 0, power: 0, cells: [], warnings: ['Choose a panel for this wall.'] };

  const mw = main.panelW / 1000, mh = main.panelH / 1000;
  const cols = Math.max(1, wall.cols | 0), rows = Math.max(1, wall.rows | 0);
  const mainW = cols * mw, mainH = rows * mh;
  const mainPxW = cols * panelPx(main.panelW, main.pitch), mainPxH = rows * panelPx(main.panelH, main.pitch);

  const strips = (wall.strips || []).map((s) => ({ ...s, lib: find(s.libId) })).filter((s) => s.lib);
  const side = (id) => strips.filter((s) => s.side === id);
  const sw = (s) => s.lib.panelW / 1000, sh = (s) => s.lib.panelH / 1000;
  const leftW = side('left').reduce((t, s) => t + sw(s), 0);
  const rightW = side('right').reduce((t, s) => t + sw(s), 0);
  const totalW = leftW + mainW + rightW;
  const topH = side('top').reduce((t, s) => t + sh(s), 0);
  const bottomH = side('bottom').reduce((t, s) => t + sh(s), 0);
  const totalH = topH + mainH + bottomH;

  const cells = [];
  const counts = {};
  const add = (libId, x, y, w, h) => { cells.push({ libId, x: r2(x), y: r2(y), w, h }); counts[libId] = (counts[libId] || 0) + 1; };

  // main block
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) add(main.id, leftW + c * mw, topH + r * mh, mw, mh);

  let pxW = mainPxW, pxH = mainPxH;
  // side strips: a column of strip panels, as tall as the main block
  let x = 0;
  side('left').forEach((s) => { columnStrip(s, x); x += sw(s); });
  x = leftW + mainW;
  side('right').forEach((s) => { columnStrip(s, x); x += sw(s); });
  function columnStrip(s, sx) {
    const n = Math.floor(mainH / sh(s) + 1e-6);
    if (Math.abs(n * sh(s) - mainH) > 0.001) warnings.push(`${s.side} strip: ${s.lib.panelH} mm panels don't fill the ${r2(mainH)} m height exactly.`);
    for (let i = 0; i < n; i++) add(s.lib.id, sx, topH + i * sh(s), sw(s), sh(s));
    pxW += panelPx(s.lib.panelW, s.lib.pitch);
  }
  // top / bottom strips: a row of strip panels, as wide as the whole wall
  let y = 0;
  side('top').forEach((s) => { rowStrip(s, y); y += sh(s); });
  y = topH + mainH;
  side('bottom').forEach((s) => { rowStrip(s, y); y += sh(s); });
  function rowStrip(s, sy) {
    const n = Math.floor(totalW / sw(s) + 1e-6);
    if (Math.abs(n * sw(s) - totalW) > 0.001) warnings.push(`${s.side} strip: ${s.lib.panelW} mm panels don't fill the ${r2(totalW)} m width exactly.`);
    for (let i = 0; i < n; i++) add(s.lib.id, i * sw(s), sy, sw(s), sh(s));
    pxH += panelPx(s.lib.panelH, s.lib.pitch);
  }

  if (strips.some((s) => Number(s.lib.pitch) !== Number(main.pitch))) warnings.push('Strip panels have a different pixel pitch from the main block.');

  const panels = Object.entries(counts).map(([libId, count]) => ({ lib: find(libId), count }));
  const noSpec = panels.filter((p) => !Number(p.lib.weight) || !Number(p.lib.power)).map((p) => p.lib.model || 'panel');
  if (noSpec.length) warnings.push(`Weight / power not filled in for ${noSpec.join(', ')}. Totals are not complete. Add them in the LED panel library.`);
  const weight = panels.reduce((t, p) => t + (Number(p.lib.weight) || 0) * p.count, 0);
  const power = panels.reduce((t, p) => t + (Number(p.lib.power) || 0) * p.count, 0);
  return { ok: true, widthM: r2(totalW), heightM: r2(totalH), pxW, pxH, panels, weight: r2(weight), power: Math.round(power), cells, warnings };
}

// 16:9 screen width in metres from its diagonal in inches.
export const tvWidth = (inch) => r2((Number(inch) || 0) * 0.0254 * (16 / Math.hypot(16, 9)));
export const tvHeight = (inch) => r2((Number(inch) || 0) * 0.0254 * (9 / Math.hypot(16, 9)));
