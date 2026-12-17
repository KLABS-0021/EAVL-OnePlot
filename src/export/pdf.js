// The full PDF: A4 landscape. Plot pages with a title block, then the lists.
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { DEPARTMENTS } from '../model/project.js';
import { TYPE_COLOR } from '../model/lx.js';
import { SOUND_COLOR } from '../model/sound.js';
import { LED_COLOR } from '../model/led.js';
import { plotPng, toPng } from './plotImage.js';
import { patchRows, lxEquipment, soundEquipment, wirelessRows, ledSheet, exportPlan } from './lists.js';

const PW = 297, PH = 210, M = 8;
const PLOT = { x: M, y: M, w: 212, h: PH - M * 2 };
const SIDE = { x: PLOT.x + PLOT.w + 4, w: PW - M - (PLOT.x + PLOT.w + 4) };
const INK = [27, 36, 48], GREY = [107, 118, 133], LINE = [210, 215, 222];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const deptColor = (id) => rgb((DEPARTMENTS.find((d) => d.id === id) || { color: '#1B2430' }).color || '#1B2430');
const ALL_COLOR = [27, 36, 48];
const fmtKg = (n) => (n ? `${n} kg` : '-');
const fmtKw = (w) => (w ? `${(w / 1000).toFixed(1)} kW` : '-');
const setTitle = (doc, t) => { (doc.__titles || (doc.__titles = []))[doc.getNumberOfPages() - 1] = t; };
// Lights still parked above the room (or never placed) are not rigged: leave them out of exports.
const rigged = (fx) => fx.filter((f) => f.placed && f.placed.pos !== 'Parking');
const today = () => new Date().toISOString().slice(0, 10);

function drawLogo(doc, logo, x, y, w, h) {
  if (!logo) {
    doc.setDrawColor(...LINE); doc.setLineDashPattern([1, 1], 0); doc.rect(x, y, w, h); doc.setLineDashPattern([], 0);
    doc.setFontSize(7); doc.setTextColor(...GREY); doc.text('Logo', x + w / 2, y + h / 2 + 1, { align: 'center' });
    return;
  }
  const s = Math.min(w / logo.w, h / logo.h);
  const lw = logo.w * s, lh = logo.h * s;
  doc.addImage(logo.url, 'PNG', x + (w - lw) / 2, y + (h - lh) / 2, lw, lh);
}

// Plot page: big plot on the left, title block on the right.
async function plotPage(doc, dept, title, data, opts) {
  setTitle(doc, title);
  const color = dept === 'all' ? ALL_COLOR : deptColor(dept);
  const img = await plotPng(dept, data, PLOT.h / PLOT.w, Math.round(PLOT.w * 8));
  doc.addImage(img.url, 'PNG', PLOT.x, PLOT.y, PLOT.w, PLOT.h, undefined, 'FAST');
  doc.setDrawColor(...INK); doc.setLineWidth(0.3); doc.rect(PLOT.x, PLOT.y, PLOT.w, PLOT.h);

  // Scale bar (bottom-left of the plot)
  const mmPerM = PLOT.w / img.view.w;
  const barM = mmPerM * 10 > 45 ? 5 : 10;
  const bx = PLOT.x + 6, by = PLOT.y + PLOT.h - 6;
  doc.setFillColor(255, 255, 255); doc.rect(bx - 2, by - 6, barM * mmPerM + 14, 9, 'F');
  doc.setLineWidth(0.5); doc.setDrawColor(...INK); doc.line(bx, by, bx + barM * mmPerM, by);
  doc.line(bx, by - 1.2, bx, by + 1.2); doc.line(bx + barM * mmPerM, by - 1.2, bx + barM * mmPerM, by + 1.2);
  doc.setFontSize(7); doc.setTextColor(...INK); doc.text(`${barM} m`, bx + barM * mmPerM + 2, by + 1);
  doc.text('0', bx, by - 2, { align: 'center' });

  // Title block
  let y = PLOT.y;
  doc.setFillColor(...color); doc.rect(SIDE.x, y, SIDE.w, 2, 'F');
  y += 5;
  drawLogo(doc, opts.logo, SIDE.x, y, SIDE.w, 20);
  y += 27;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...color);
  doc.text(title.toUpperCase(), SIDE.x, y);
  y += 3;
  doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.line(SIDE.x, y, SIDE.x + SIDE.w, y);
  y += 5;
  const info = data.project.info;
  const fields = [['Event', info.event], ['Venue', info.venue || '-'], ['Date', info.date || '-'], ['Pax', info.pax ? String(info.pax) : '-'], ['Designer', info.designer || '-'], ['Revision', info.revision || 'A']];
  fields.forEach(([k, v]) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(...GREY); doc.text(k.toUpperCase(), SIDE.x, y);
    doc.setFont('helvetica', k === 'Event' ? 'bold' : 'normal'); doc.setFontSize(8.5); doc.setTextColor(...INK);
    doc.text(doc.splitTextToSize(String(v), SIDE.w - 17)[0], SIDE.x + 17, y);
    y += 5;
  });
  y += 1; doc.line(SIDE.x, y, SIDE.x + SIDE.w, y); y += 5;

  // Legend
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...GREY); doc.text('LEGEND', SIDE.x, y); y += 4.5;
  const legend = legendRows(dept, data).slice(0, 14);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
  const legendEnd = PH - M - 48;
  let hidden = 0;
  legend.forEach((r) => {
    if (y > legendEnd) { hidden += 1; return; }
    if (r.img) {
      // Drawing of the fixture, with a colour bar for its type
      const box = 9, s = Math.min(box / r.img.w, box / r.img.h);
      const iw = r.img.w * s, ih = r.img.h * s;
      doc.setFillColor(...rgb(r.color)); doc.rect(SIDE.x, y - 3, 1.2, box, 'F');
      doc.addImage(r.img.url, 'PNG', SIDE.x + 2.2 + (box - iw) / 2, y - 3 + (box - ih) / 2, iw, ih);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...INK);
      doc.text(doc.splitTextToSize(r.text, SIDE.w - 14)[0], SIDE.x + 13, y + 0.6);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(...GREY);
      doc.text(r.sub || '', SIDE.x + 13, y + 4);
      doc.setFontSize(7.5);
      y += 10.5;
      return;
    }
    doc.setFillColor(...rgb(r.color)); doc.rect(SIDE.x, y - 2.4, 3, 3, 'F');
    doc.setTextColor(...INK);
    doc.text(doc.splitTextToSize(r.text, SIDE.w - 5)[0], SIDE.x + 5, y);
    y += 4.3;
  });
  if (hidden) { doc.setTextColor(...GREY); doc.text(`+ ${hidden} more (see equipment list)`, SIDE.x, y); y += 4.3; }
  if (!legend.length) { doc.setTextColor(...GREY); doc.text('Nothing placed yet.', SIDE.x, y); y += 4.3; }

  // Key to typical: what the labels around each light mean (lighting and combined plots)
  if ((dept === 'lx' || dept === 'all') && data.fixtures && data.fixtures.some((f) => f.placed) && y < PH - M - 40) {
    y += 1; doc.setDrawColor(...LINE); doc.line(SIDE.x, y, SIDE.x + SIDE.w, y); y += 5;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...GREY); doc.text('KEY TO TYPICAL', SIDE.x, y); y += 4;
    const cx = SIDE.x + 5;
    doc.setDrawColor(...INK); doc.setLineWidth(0.3); doc.circle(cx, y + 1.5, 2.2);
    doc.setFont('courier', 'bold'); doc.setFontSize(6.5); doc.setTextColor(...INK); doc.text('NAME 01', cx, y + 6.5, { align: 'center' });
    doc.setTextColor(31, 95, 214); doc.text('U1 / 001', cx, y + 9.3, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(...INK);
    doc.text('Fixture (symbol per type, see legend)', SIDE.x + 14, y + 2.2);
    doc.text('Name (FID in the DMX patch list)', SIDE.x + 14, y + 6.5);
    doc.text('DMX universe / start address', SIDE.x + 14, y + 9.3);
    doc.setTextColor(...GREY);
    doc.text('CL = centre line · TRIM = height to the truss', SIDE.x, y + 13.5);
    y += 17;
  }

  // Notes
  const notes = (info.notes || '').trim();
  if (notes && y < 165) {
    y += 2; doc.line(SIDE.x, y, SIDE.x + SIDE.w, y); y += 5;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...GREY); doc.text('NOTES', SIDE.x, y); y += 4;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...INK);
    const lines = doc.splitTextToSize(notes, SIDE.w);
    const room = Math.max(1, Math.floor((PH - M - 14 - y) / 3.4));
    doc.text(lines.slice(0, room), SIDE.x, y, { lineHeightFactor: 1.25 });
  }

  // Scale + printed date
  const ratio = Math.round(1000 / mmPerM / 10) * 10;
  doc.setFontSize(6.5); doc.setTextColor(...GREY);
  doc.text(`Scale about 1:${ratio} on A4 · Grid 1 m / 5 m · Printed ${today()}`, SIDE.x, PH - M - 6);
}

function legendRows(dept, data) {
  const { project, fixtures, soundLib, ledLib } = data;
  const rows = [];
  if (dept === 'all') {
    const placed = fixtures.filter((f) => f.placed).length;
    if (fixtures.length) rows.push({ color: '#1F5FD6', text: `Lighting: ${fixtures.length} fixtures (${placed} placed), ${project.lx.trusses.length} truss${project.lx.trusses.length === 1 ? '' : 'es'}` });
    const spk = project.sound.items.filter((i) => i.kind === 'speaker').length, mics = project.sound.items.filter((i) => i.kind === 'mic').length;
    if (project.sound.items.length) rows.push({ color: SOUND_COLOR, text: `Sound: ${spk} speakers, ${mics} mics` });
    if (project.led.walls.length || project.led.screens.length) rows.push({ color: LED_COLOR, text: `LED: ${project.led.walls.length} walls, ${project.led.screens.length} screens` });
    if (data.seating && data.seating.placedSeats) rows.push({ color: '#A9B2BF', text: `Seating: ${data.seating.placedSeats} seats` });
    return rows;
  }
  if (dept === 'lx') {
    lxEquipment(fixtures.filter((f) => f.placed)).rows.forEach((r) => rows.push({ color: TYPE_COLOR[r.type] || '#1F5FD6', text: `${r.item} x ${r.qty}`, sub: r.type, img: (data.lxImgs || {})[r.libId] }));
    if (project.lx.trusses.length) rows.push({ color: '#8A94A3', text: `Trusses / booms: ${project.lx.trusses.length}` });
    return rows;
  }
  if (dept === 'sound') {
    const eq = soundEquipment(project.sound, soundLib);
    eq.rows.forEach((r) => rows.push({ color: SOUND_COLOR, text: `${r.item === 'Mic' ? r.type : r.item} x ${r.qty}` }));
    if (eq.cables.length) rows.push({ color: '#DC6803', text: `Cable runs: ${eq.cables.length} (${eq.cableTotal} m)` });
    return rows;
  }
  const s = ledSheet(project.led, ledLib);
  s.walls.forEach((w) => rows.push({ color: LED_COLOR, text: `${w.name}: ${w.size}, ${w.px} px` }));
  s.tvs.forEach((t) => rows.push({ color: '#1B2430', text: `${t.item} x ${t.qty}` }));
  return rows;
}

// List page header (repeated on every page of a long table).
function listHeader(doc, title, color, data, logo) {
  setTitle(doc, title);
  const info = data.project.info;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(...color);
  doc.text(title.toUpperCase(), M + 4, 15);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...GREY);
  doc.text([info.event, info.venue, info.date, `Rev ${info.revision || 'A'}`].filter(Boolean).join('  ·  '), M + 4, 21);
  drawLogo(doc, logo, PW - M - 4 - 42, 8, 42, 15);
  doc.setFillColor(...color); doc.rect(M + 4, 24.5, PW - (M + 4) * 2, 0.8, 'F');
}

function listTable(doc, title, color, data, opts, head, body, extra = {}) {
  doc.addPage();
  listHeader(doc, title, color, data, opts.logo);
  autoTable(doc, {
    head: [head], body, startY: 29,
    margin: { left: M + 4, right: M + 4, top: 29, bottom: 14 },
    styles: { fontSize: 8.5, cellPadding: 1.6, textColor: INK, lineColor: LINE, lineWidth: 0.1 },
    headStyles: { fillColor: color, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [247, 248, 250] },
    didDrawPage: (d) => { if (d.pageNumber > 1) listHeader(doc, title + ' (cont.)', color, data, opts.logo); },
    ...extra,
  });
  return doc.lastAutoTable.finalY;
}

function note(doc, y, lines, color = GREY) {
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...color);
  lines.forEach((t, i) => doc.text(t, M + 4, y + 6 + i * 4.5));
}

export async function buildPdf(input, opts = {}) {
  let data = { ...input, fixtures: rigged(input.fixtures) };
  const { project, fixtures, patch, soundLib, ledLib } = data;
  const plan = exportPlan(data).map((p) => p.id);
  // Small PNGs of the fixture drawings / photos for the legend
  const lxImgs = {};
  for (const f of fixtures) {
    if (lxImgs[f.libId] !== undefined) continue;
    lxImgs[f.libId] = null;
    if (f.lib.photo) { try { lxImgs[f.libId] = await toPng(f.lib.photo, 240); } catch { /* no picture */ } }
  }
  data = { ...data, lxImgs };
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setProperties({ title: `${project.info.event} - OnePlot`, creator: 'OnePlot' });

  const plots = [['plot-all', 'all', 'Combined plot'], ['plot-lx', 'lx', 'Lighting plot'], ['plot-sound', 'sound', 'Sound plot'], ['plot-led', 'led', 'LED / video plot']];
  let first = true;
  for (const [id, dept, title] of plots) {
    if (!plan.includes(id)) continue;
    if (!first) doc.addPage();
    first = false;
    await plotPage(doc, dept, title, data, opts);
    if (opts.onProgress) opts.onProgress(title);
  }

  const lx = lxEquipment(fixtures);
  if (plan.includes('patch')) {
    const rows = patchRows(fixtures, patch);
    const clash = new Set(rows.map((r, i) => (r.clash ? i : -1)));
    const y = listTable(doc, 'DMX patch list', deptColor('lx'), data, opts,
      ['Name', 'FID', 'Model', 'Mode', 'Ch', 'Universe / address', 'Range', 'Position'],
      rows.map((r) => [r.name, r.fid, r.model, r.mode, r.ch, r.addr, r.range, r.pos]),
      { didParseCell: (c) => { if (c.section === 'body' && clash.has(c.row.index)) { c.cell.styles.textColor = [217, 45, 32]; c.cell.styles.fontStyle = 'bold'; } } });
    if (patch.clash.size) note(doc, y, [`Warning: ${patch.clash.size} fixtures clash (shown in red). Check the addresses before the show.`], [217, 45, 32]);
    // Instrument schedule: the same lights listed by hanging position, for the crew hanging the rig
    const trimOf = (pos) => { const t = (project.lx.trusses || []).find((z) => z.name === pos); return t && Number(t.trim) ? `${t.trim} m` : pos === 'Floor' ? 'Floor' : '-'; };
    const byPos = [...rows].sort((a, b) => String(a.pos).localeCompare(String(b.pos)) || a.fid - b.fid);
    listTable(doc, 'Instrument schedule (by position)', deptColor('lx'), data, opts,
      ['Position', 'Trim', 'Name', 'FID', 'Model', 'Mode', 'Universe / address'],
      byPos.map((r) => [r.pos, trimOf(r.pos), r.name, r.fid, r.model, r.mode, r.addr]));
  }
  if (plan.includes('lx-eq')) {
    const y = listTable(doc, 'Lighting equipment list', deptColor('lx'), data, opts,
      ['Item', 'Type', 'Qty', 'Unit weight', 'Unit power', 'Total weight', 'Total power'],
      [...lx.rows.map((r) => [r.item, r.type, r.qty, fmtKg(r.weight), r.power ? `${r.power} W` : '-', fmtKg(r.totWeight), fmtKw(r.totPower)]),
        [{ content: 'Total', colSpan: 2, styles: { fontStyle: 'bold' } }, { content: String(fixtures.length), styles: { fontStyle: 'bold' } }, '', '', { content: fmtKg(lx.weight), styles: { fontStyle: 'bold' } }, { content: fmtKw(lx.power), styles: { fontStyle: 'bold' } }]]);
    if (lx.missing.length) note(doc, y, [`Weight / power not filled in for: ${lx.missing.join(', ')}.`]);
  }
  const snd = soundEquipment(project.sound, soundLib);
  if (plan.includes('snd-eq')) {
    let y = listTable(doc, 'Sound equipment list', deptColor('sound'), data, opts,
      ['Item', 'Type', 'Qty', 'Unit weight', 'Unit power', 'Total weight', 'Total power'],
      [...snd.rows.map((r) => [r.item, r.type, r.qty, fmtKg(Number(r.weight)), Number(r.power) ? `${r.power} W` : '-', fmtKg(r.totWeight), fmtKw(r.totPower)]),
        [{ content: 'Total', colSpan: 5, styles: { fontStyle: 'bold' } }, { content: fmtKg(snd.weight), styles: { fontStyle: 'bold' } }, { content: fmtKw(snd.power), styles: { fontStyle: 'bold' } }]]);
    if (snd.cables.length) {
      autoTable(doc, {
        head: [['Cable run', 'Length']], body: [...snd.cables.map((c) => [c.name, `${c.len} m`]), [{ content: 'Total', styles: { fontStyle: 'bold' } }, { content: `${snd.cableTotal} m`, styles: { fontStyle: 'bold' } }]],
        startY: y + 8, margin: { left: M + 4, top: 29, bottom: 14 }, tableWidth: 90,
        styles: { fontSize: 8.5, cellPadding: 1.6, textColor: INK, lineColor: LINE, lineWidth: 0.1 }, headStyles: { fillColor: [220, 104, 3], textColor: 255 },
      });
      y = doc.lastAutoTable.finalY;
    }
  }
  if (plan.includes('wireless')) {
    const w = wirelessRows(project.sound);
    const y = listTable(doc, 'Wireless list', deptColor('sound'), data, opts, ['#', 'Name', 'Type', 'Frequency', 'Battery check'], w.map((r) => [r.no, r.name, r.type, '', '']));
    note(doc, y, ['Frequency and battery columns are left blank to fill in on site.']);
  }
  const led = ledSheet(project.led, ledLib);
  if (plan.includes('led-spec')) {
    let y = 29;
    if (led.walls.length) {
      y = listTable(doc, 'LED wall spec sheet', deptColor('led'), data, opts,
        ['Wall', 'Main panel', 'Grid', 'Strips', 'Size', 'Resolution (px)', 'Panels', 'Curve', 'Mounting', 'Weight', 'Power'],
        led.walls.map((w) => [w.name, w.panel, w.grid, w.strips, w.size, w.px, w.panels, w.curve, w.mount, fmtKg(w.weight), fmtKw(w.power)]),
        { styles: { fontSize: 7.8, cellPadding: 1.4, textColor: INK, lineColor: LINE, lineWidth: 0.1 } });
    } else {
      doc.addPage(); listHeader(doc, 'LED / video spec sheet', deptColor('led'), data, opts.logo);
    }
    if (led.panels.length) {
      autoTable(doc, {
        head: [['Panel', 'Qty', 'Unit weight', 'Unit power', 'Total weight', 'Total power']],
        body: [...led.panels.map((r) => [r.item, r.qty, fmtKg(r.weight), r.power ? `${r.power} W` : '-', fmtKg(r.totWeight), fmtKw(r.totPower)])],
        startY: y + 8, margin: { left: M + 4, top: 29, bottom: 14 }, tableWidth: 170,
        styles: { fontSize: 8.5, cellPadding: 1.6, textColor: INK, lineColor: LINE, lineWidth: 0.1 }, headStyles: { fillColor: deptColor('led'), textColor: 255 },
      });
      y = doc.lastAutoTable.finalY;
    }
    if (led.screens.length) {
      autoTable(doc, {
        head: [['Screen', 'Size', 'Width', 'Use', 'Mounting']], body: led.screens.map((t) => [t.name, t.size, t.width, t.use, t.mount]),
        startY: y + 8, margin: { left: M + 4, top: 29, bottom: 14 }, tableWidth: 170,
        styles: { fontSize: 8.5, cellPadding: 1.6, textColor: INK, lineColor: LINE, lineWidth: 0.1 }, headStyles: { fillColor: [27, 36, 48], textColor: 255 },
      });
      y = doc.lastAutoTable.finalY;
    }
    const warn = [...new Set(led.walls.flatMap((w) => w.warnings.filter((t) => !t.startsWith('Weight / power')).map((t) => `${w.name}: ${t}`)))];
    if (led.missing.length) warn.unshift(`Weight / power not filled in for ${led.missing.join(', ')}. Add them in the LED panel library.`);
    if (warn.length) note(doc, y, warn.slice(0, 5));
  }

  // Weight & power summary
  const rows = [];
  if (fixtures.length) rows.push(['Lighting', fmtKg(lx.weight), fmtKw(lx.power), lx.missing.length ? 'Some fixtures have no weight / power' : '']);
  if (project.sound.items.length) rows.push(['Sound', fmtKg(snd.weight), fmtKw(snd.power), '']);
  if (project.led.walls.length) rows.push(['LED', fmtKg(led.weight), fmtKw(led.power), led.missing.length ? `Not filled in: ${led.missing.join(', ')}` : '']);
  const tw = Math.round((lx.weight + snd.weight + led.weight) * 10) / 10, tp = lx.power + snd.power + led.power;
  rows.push([{ content: 'Total', styles: { fontStyle: 'bold' } }, { content: fmtKg(tw), styles: { fontStyle: 'bold' } }, { content: fmtKw(tp), styles: { fontStyle: 'bold' } }, '']);
  const y = listTable(doc, 'Weight & power summary', ALL_COLOR, data, opts, ['Department', 'Weight', 'Power (max)', 'Note'], rows, { tableWidth: 200 });
  note(doc, y, ['Power is the maximum draw from the libraries. Totals only include items that have weight / power filled in.']);

  // Page numbers
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(...GREY);
    doc.text(`OnePlot  ·  Page ${i} of ${n}`, PW - M - (i <= plan.filter((p) => p.startsWith('plot')).length ? 0 : 4), PH - M + (i <= plan.filter((p) => p.startsWith('plot')).length ? -2 : 2), { align: 'right' });
  }
  const titles = Array.from({ length: n }, (_, i) => (doc.__titles || [])[i] || `Page ${i + 1}`);
  return { blob: doc.output('blob'), titles };
}

// Single plot as a PNG (for a quick share on WhatsApp etc.).
export async function plotPngBlob(dept, data) {
  const img = await plotPng(dept, { ...data, fixtures: rigged(data.fixtures) }, PLOT.h / PLOT.w, 3000);
  return dataUrlToBlob(img.url);
}

export function dataUrlToBlob(url) {
  const [head, b64] = url.split(',');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: head.slice(5).split(';')[0] });
}

// SHOW LIGHT looks: one A4 page per look (plot with beams + title block).
export async function buildLooksPdf(input, looks, opts = {}) {
  const data = { ...input, fixtures: rigged(input.fixtures) };
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setProperties({ title: `${data.project.info.event} - SHOW LIGHT looks`, creator: 'OnePlot' });
  const lxImgs = {};
  for (const f of data.fixtures) {
    if (lxImgs[f.libId] !== undefined) continue;
    lxImgs[f.libId] = null;
    if (f.lib.photo) { try { lxImgs[f.libId] = await toPng(f.lib.photo, 240); } catch { /* no picture */ } }
  }
  for (let i = 0; i < looks.length; i++) {
    if (i) doc.addPage();
    const l = looks[i];
    await plotPage(doc, 'lx', /^look \d+$/i.test(l.name.trim()) ? l.name : `Look ${i + 1}: ${l.name}`, { ...data, lxImgs, showLook: l }, opts);
  }
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(...GREY);
    doc.text(`OnePlot  ·  SHOW LIGHT  ·  Page ${i} of ${n}`, PW - M, PH - M - 2, { align: 'right' });
  }
  return doc.output('blob');
}

export async function lookPngBlob(data, look) {
  const img = await plotPng('lx', { ...data, fixtures: rigged(data.fixtures), showLook: look }, PLOT.h / PLOT.w, 3000);
  return dataUrlToBlob(img.url);
}
