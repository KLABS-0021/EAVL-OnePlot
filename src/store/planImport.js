// Load a venue plan (PDF page or photo) as a picture to trace over.
// The picture is kept with the project (as an image), so it works offline afterwards.
import { loadPdfjs } from '../components/PdfPreview.jsx';

const MAX = 2400; // pixels on the long side: sharp enough to trace, small enough to save

function toCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; }

/** Returns { src, wPx, hPx, pages, page }. For a PDF, `page` picks the page (1 = first). */
export async function loadPlanFile(file, page = 1) {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (isPdf) {
    const lib = await loadPdfjs();
    const pdf = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
    try {
      const n = Math.min(Math.max(1, page), pdf.numPages);
      const pg = await pdf.getPage(n);
      const v1 = pg.getViewport({ scale: 1 });
      const vp = pg.getViewport({ scale: MAX / Math.max(v1.width, v1.height) });
      const c = toCanvas(vp.width, vp.height);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, c.width, c.height);
      await pg.render({ canvasContext: ctx, viewport: vp }).promise;
      return { src: c.toDataURL('image/jpeg', 0.85), wPx: c.width, hPx: c.height, pages: pdf.numPages, page: n };
    } finally { pdf.destroy && pdf.destroy(); }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('Could not read that picture.')); i.src = url; });
    const k = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const c = toCanvas(img.naturalWidth * k, img.naturalHeight * k);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return { src: c.toDataURL('image/jpeg', 0.85), wPx: c.width, hPx: c.height, pages: 1, page: 1 };
  } finally { URL.revokeObjectURL(url); }
}

/** Turn the picture 90° (plans often come sideways). */
export async function rotatePlan(src) {
  const img = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = src; });
  const c = toCanvas(img.naturalHeight, img.naturalWidth);
  const ctx = c.getContext('2d');
  ctx.translate(c.width, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(img, 0, 0);
  return { src: c.toDataURL('image/jpeg', 0.85), wPx: c.width, hPx: c.height };
}
