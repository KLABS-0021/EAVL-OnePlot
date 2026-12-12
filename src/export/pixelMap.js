// LED pixel map: a PNG at the wall's real pixel size, for the media server / content team.
// Every panel gets its own colour block with its column / row, plus a centre cross and the wall info.
import { wallSpec, panelPx } from '../model/led.js';

export function pixelCells(wall, ledLib) {
  const spec = wallSpec(wall, ledLib);
  const main = ledLib.find((l) => l.id === wall.libId);
  if (!spec.ok || !main) return { spec, cells: [] };
  const pxPerM = 1000 / Number(main.pitch);
  const xs = [...new Set(spec.cells.map((c) => c.x))].sort((a, b) => a - b);
  const ys = [...new Set(spec.cells.map((c) => c.y))].sort((a, b) => a - b);
  const cells = spec.cells.map((c) => {
    const lib = ledLib.find((l) => l.id === c.libId);
    return {
      col: xs.indexOf(c.x) + 1, row: ys.indexOf(c.y) + 1,
      x: Math.round(c.x * pxPerM), y: Math.round(c.y * pxPerM),
      w: panelPx(lib.panelW, lib.pitch), h: panelPx(lib.panelH, lib.pitch),
      strip: c.libId !== main.id,
    };
  });
  return { spec, cells };
}

export function pixelMapBlob(wall, ledLib) {
  const { spec, cells } = pixelCells(wall, ledLib);
  if (!cells.length) return Promise.reject(new Error('This wall has no panel chosen.'));
  const W = spec.pxW, H = spec.pxH;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';

  cells.forEach((p) => {
    const hue = (p.col * 47) % 360;
    const light = (p.col + p.row) % 2 ? 42 : 30;
    g.fillStyle = p.strip ? `hsl(${hue} 25% ${light + 8}%)` : `hsl(${hue} 70% ${light}%)`;
    g.fillRect(p.x, p.y, p.w, p.h);
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1;
    g.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);
    const fsz = Math.floor(Math.min(p.w / 4.5, p.h / 3.5));
    if (fsz >= 8) {
      g.fillStyle = '#fff'; g.font = `700 ${fsz}px Arial, sans-serif`;
      g.fillText(`C${p.col} R${p.row}`, p.x + p.w / 2, p.y + p.h / 2 - fsz * 0.55);
      g.font = `${Math.max(7, Math.floor(fsz * 0.7))}px Arial, sans-serif`;
      g.fillStyle = 'rgba(255,255,255,0.8)';
      g.fillText(`${p.x},${p.y}`, p.x + p.w / 2, p.y + p.h / 2 + fsz * 0.6);
    }
  });

  // Centre cross, diagonals and a circle to check scaling and alignment.
  g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = Math.max(2, Math.round(Math.min(W, H) / 400));
  g.beginPath();
  g.moveTo(0, 0); g.lineTo(W, H); g.moveTo(W, 0); g.lineTo(0, H);
  g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.moveTo(0, H / 2); g.lineTo(W, H / 2);
  g.stroke();
  g.beginPath(); g.arc(W / 2, H / 2, Math.min(W, H) * 0.42, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(1, 1, W - 2, H - 2);

  // Info box in the middle.
  const fs = Math.max(14, Math.round(Math.min(W, H) / 16));
  const lines = [wall.name.toUpperCase(), `${W} x ${H} px`, `${spec.widthM} x ${spec.heightM} m · ${cells.length} panels`];
  g.font = `700 ${fs}px Arial, sans-serif`;
  const bw = Math.max(...lines.map((t) => g.measureText(t).width)) + fs * 1.6;
  const bh = fs * 4.4;
  g.fillStyle = 'rgba(0,0,0,0.78)'; g.fillRect(W / 2 - bw / 2, H / 2 - bh / 2, bw, bh);
  g.fillStyle = '#fff';
  g.fillText(lines[0], W / 2, H / 2 - fs * 1.2);
  g.font = `${Math.round(fs * 0.8)}px Arial, sans-serif`;
  g.fillText(lines[1], W / 2, H / 2);
  g.fillText(lines[2], W / 2, H / 2 + fs * 1.1);

  return new Promise((resolve) => c.toBlob(resolve, 'image/png'));
}
