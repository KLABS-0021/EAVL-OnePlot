// The PDF's built-in fonts only know Western letters. Text with anything else (Chinese, Tamil, Arabic, arrows…)
// is drawn as a small sharp picture with the device's own fonts, at the same place and size.
const CP1252 = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
export const plain = (s) => [...String(s)].every((c) => { const n = c.codePointAt(0); return (n >= 0x20 && n <= 0x7e) || (n >= 0xa0 && n <= 0xff) || n === 10 || CP1252.includes(c); });
const FONT = '"Helvetica Neue", Helvetica, Arial, "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", "Noto Sans", sans-serif';
const PX = 48; // pixels per text size (sharp when printed)

/** Split text that has no spaces between words (Chinese) as well as text that has. width(s) → size of s. */
export function wrapAny(text, max, width) {
  const out = [];
  String(text).split('\n').forEach((para) => {
    let line = '';
    (para.match(/[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]|[^\s\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]+\s*|\s+/g) || ['']).forEach((w0) => {
      let w = w0;
      if (width((line + w).trimEnd()) <= max) { line += w; return; }
      if (line.trim()) { out.push(line.trimEnd()); line = ''; w = w.trimStart(); }
      while (width(w.trimEnd()) > max && w.length > 1) { let n = w.length - 1; while (n > 1 && width(w.slice(0, n)) > max) n -= 1; out.push(w.slice(0, n)); w = w.slice(n); }
      line = w;
    });
    out.push(line.trimEnd());
  });
  return out;
}

/** Teach one PDF to write every language. */
export function anyLanguage(doc) {
  const g = document.createElement('canvas').getContext('2d');
  const css = () => `${/bold/.test(doc.getFont().fontStyle) ? 'bold ' : ''}${PX}px ${FONT}`;
  const wide = (s) => { g.font = css(); return g.measureText(String(s)).width / PX; }; // in text sizes
  const own = { text: doc.text.bind(doc), split: doc.splitTextToSize.bind(doc), unit: doc.getStringUnitWidth.bind(doc), width: doc.getTextWidth.bind(doc) };
  const k = doc.internal.scaleFactor;
  const list = (t) => (Array.isArray(t) ? t : String(t).split('\n'));
  doc.getStringUnitWidth = (s, o) => (plain(s) ? own.unit(s, o) : wide(s));
  doc.getTextWidth = (s) => (plain(s) ? own.width(s) : (wide(s) * doc.getFontSize()) / k);
  doc.splitTextToSize = (t, max, o = {}) => {
    if (list(t).every(plain)) return own.split(t, max, o);
    const fs = o.fontSize || doc.getFontSize();
    return list(t).flatMap((x) => wrapAny(x, max, (s) => (doc.getStringUnitWidth(s, o) * fs) / k));
  };
  doc.text = (t, x, y, o = {}, ...rest) => {
    const lines = list(t);
    if (lines.every(plain)) return own.text(t, x, y, o, ...rest);
    const fs = doc.getFontSize() / k, step = fs * ((o && o.lineHeightFactor) || doc.getLineHeightFactor()), al = (o && o.align) || 'left';
    lines.forEach((s, i) => {
      if (!s) return;
      if (plain(s)) { own.text(s, x, y + i * step, { align: al === 'justify' ? 'left' : al }); return; }
      const w = wide(s), c = document.createElement('canvas');
      c.width = Math.ceil(w * PX) + 4; c.height = Math.ceil(PX * 1.5);
      const q = c.getContext('2d'); q.font = css(); q.fillStyle = doc.getTextColor(); q.textBaseline = 'alphabetic'; q.fillText(s, 2, PX * 1.1);
      const left = al === 'center' ? x - (w * fs) / 2 : al === 'right' ? x - w * fs : x;
      doc.addImage(c.toDataURL('image/png'), 'PNG', left - (2 / PX) * fs, y + i * step - 1.1 * fs, (c.width / PX) * fs, (c.height / PX) * fs, undefined, 'FAST');
    });
    return doc;
  };
  return doc;
}

/** At most n lines; the last one ends in … when there was more. */
export function fitLines(doc, text, width, n) {
  const l = doc.splitTextToSize(String(text), width);
  if (l.length <= n) return l;
  let last = l[n - 1];
  while (last.length > 1 && doc.getTextWidth(last + '…') > width) last = last.slice(0, -1);
  return [...l.slice(0, n - 1), last.trimEnd() + '…'];
}
