// LED wall test pattern, drawn like the ones LED processors and pattern generators put up on site:
// every panel outlined and numbered (column.row), colour bars, a grey ramp, a centre circle with
// crosshair and diagonals (shows if the picture is stretched), and the wall's name, resolution and size.
// Drawn on a canvas so the 3D view (as a texture) and the front views (as a picture) show the same thing.

const cache = new Map();

/**
 * @param {object} o { name, pxW, pxH, widthM, heightM, panelW, panelH (metres, optional), pitch (mm, optional) }
 * @returns {HTMLCanvasElement}
 */
export function ledTestCanvas(o) {
  const key = JSON.stringify(o);
  if (cache.has(key)) return cache.get(key);
  const W = Math.max(0.1, o.widthM || 1), H = Math.max(0.1, o.heightM || 1);
  const big = o.maxPx || 2048; // TVs pass a small size: a 512 px pattern is plenty for a monitor
  const k = Math.min(big / W, (big * 0.5625) / H);
  const cw = Math.max(64, Math.round(W * k)), ch = Math.max(36, Math.round(H * k));
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const x = c.getContext('2d');
  const m = Math.min(cw, ch);

  // panels: alternate dark tiles with a bright outline and their number
  const pw = o.panelW || W, ph = o.panelH || H;
  const cols = Math.max(1, Math.round(W / pw)), rows = Math.max(1, Math.round(H / ph));
  const tw = cw / cols, th = ch / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    x.fillStyle = (i + j) % 2 ? '#1A1F2E' : '#232A3D';
    x.fillRect(i * tw, j * th, tw + 1, th + 1);
  }
  x.strokeStyle = '#7C8BB0'; x.lineWidth = Math.max(1, m / 400);
  x.beginPath();
  for (let i = 0; i <= cols; i++) { x.moveTo(Math.round(i * tw) + 0.5, 0); x.lineTo(Math.round(i * tw) + 0.5, ch); }
  for (let j = 0; j <= rows; j++) { x.moveTo(0, Math.round(j * th) + 0.5); x.lineTo(cw, Math.round(j * th) + 0.5); }
  x.stroke();
  if (cols * rows <= 600) {
    const nf = Math.max(7, Math.min(th * 0.22, tw * 0.22));
    x.fillStyle = '#9AA8C8'; x.font = `600 ${nf}px Inter, Arial, sans-serif`; x.textAlign = 'left'; x.textBaseline = 'top';
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) x.fillText(`${i + 1}.${j + 1}`, i * tw + nf * 0.35, j * th + nf * 0.3);
  }

  // colour bars across the middle and a grey ramp under them
  const bars = ['#FFFFFF', '#FFFF00', '#00FFFF', '#00FF00', '#FF00FF', '#FF0000', '#0000FF', '#000000'];
  const by = ch * 0.3, bh = ch * 0.2, bx = cw * 0.08, bw = cw * 0.84;
  bars.forEach((col, i) => { x.fillStyle = col; x.fillRect(bx + (bw * i) / bars.length, by, bw / bars.length + 1, bh); });
  const g = x.createLinearGradient(bx, 0, bx + bw, 0); g.addColorStop(0, '#000'); g.addColorStop(1, '#FFF');
  x.fillStyle = g; x.fillRect(bx, by + bh, bw, ch * 0.06);
  // primary ramps (red, green, blue) — show banding and dead colour channels
  ['#FF0000', '#00FF00', '#0000FF'].forEach((col, i) => {
    const gr = x.createLinearGradient(bx, 0, bx + bw, 0); gr.addColorStop(0, '#000'); gr.addColorStop(1, col);
    x.fillStyle = gr; x.fillRect(bx, by + bh + ch * 0.06 + (ch * 0.035) * i, bw, ch * 0.035);
  });

  // geometry: diagonals, crosshair and a circle that touches top and bottom
  x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = Math.max(1.5, m / 250);
  x.beginPath(); x.moveTo(0, 0); x.lineTo(cw, ch); x.moveTo(cw, 0); x.lineTo(0, ch);
  x.moveTo(cw / 2, 0); x.lineTo(cw / 2, ch); x.moveTo(0, ch / 2); x.lineTo(cw, ch / 2); x.stroke();
  x.beginPath(); x.arc(cw / 2, ch / 2, ch * 0.48, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.arc(cw / 2, ch / 2, m * 0.06, 0, Math.PI * 2); x.stroke();
  // corner markers (shows if the edges are cut off)
  x.fillStyle = '#FF3B30'; const cm = Math.max(4, m * 0.035);
  [[0, 0], [cw - cm, 0], [0, ch - cm], [cw - cm, ch - cm]].forEach(([a, b]) => x.fillRect(a, b, cm, cm));
  x.strokeStyle = '#FFFFFF'; x.lineWidth = Math.max(2, m / 140); x.strokeRect(1, 1, cw - 2, ch - 2);

  // labels: name, resolution (big), size and pitch — on a dark plate so they always read
  const lines = [o.name || 'LED wall', `${o.pxW} × ${o.pxH} px`, `${round(W)} × ${round(H)} m${o.pitch ? ` · P${o.pitch}` : ''} · ${cols} × ${rows} panels`];
  const longest = Math.max(...lines.map((l) => l.length));
  const fs = Math.max(9, Math.min(ch * 0.075, (cw * 0.8) / (longest * 0.55)));
  const plateH = fs * 3.9, plateW = Math.min(cw * 0.9, longest * fs * 0.62 + fs * 2);
  const py = ch * 0.06;
  x.fillStyle = 'rgba(0,0,0,.78)'; x.fillRect(cw / 2 - plateW / 2, py, plateW, plateH);
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#FFFFFF';
  x.font = `600 ${fs * 0.8}px Inter, Arial, sans-serif`; x.fillText(lines[0], cw / 2, py + fs * 0.75);
  x.font = `800 ${fs * 1.25}px Inter, Arial, sans-serif`; x.fillText(lines[1], cw / 2, py + fs * 1.95);
  x.font = `500 ${fs * 0.7}px Inter, Arial, sans-serif`; x.fillStyle = '#C9D2E3'; x.fillText(lines[2], cw / 2, py + fs * 3.15);

  if (cache.size > 40) cache.clear();
  cache.set(key, c);
  return c;
}

const round = (n) => Math.round(n * 100) / 100;
const urls = new Map();
/** The same pattern as a picture (for the SVG front views). */
export function ledTestUrl(o) {
  const key = JSON.stringify(o);
  if (!urls.has(key)) { if (urls.size > 40) urls.clear(); urls.set(key, ledTestCanvas(o).toDataURL('image/png')); }
  return urls.get(key);
}
