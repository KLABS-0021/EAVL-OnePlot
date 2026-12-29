// Weight and power per department. Something nobody has filled in is "not filled in", never 0 kg.
import { wallSpec } from './led.js';

export const filled = (v) => v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v)) && Number(v) > 0;
const add = (list) => list.reduce((t, x) => ({
  kg: t.kg + (filled(x.kg) ? Number(x.kg) * x.n : 0), w: t.w + (filled(x.w) ? Number(x.w) * x.n : 0),
  noKg: t.noKg + (filled(x.kg) ? 0 : x.n), noW: t.noW + (filled(x.w) ? 0 : x.n), n: t.n + x.n,
}), { kg: 0, w: 0, noKg: 0, noW: 0, n: 0 });

/** { lx, sound, led, total }: each { kg, w, noKg, noW, n } (noKg = how many have no weight filled in). Mics, mixers and stage boxes are not counted. */
export function loads(project, { fixtures = [], soundLib = [], ledLib = [] } = {}) {
  const lx = add(fixtures.map((f) => ({ kg: f.weight, w: f.power, n: 1 })));
  const sound = add((project.sound.items || []).filter((i) => i.kind === 'speaker' || i.kind === 'amp').map((i) => { const l = i.kind === 'amp' ? i : soundLib.find((x) => x.id === i.libId) || {}; return { kg: l.weight, w: l.power, n: 1 }; }));
  const led = add((project.led.walls || []).flatMap((w) => wallSpec(w, ledLib).panels.map((p) => ({ kg: p.lib.weight, w: p.lib.power, n: p.count }))));
  const total = [lx, sound, led].reduce((a, b) => ({ kg: a.kg + b.kg, w: a.w + b.w, noKg: a.noKg + b.noKg, noW: a.noW + b.noW, n: a.n + b.n }));
  return { lx, sound, led, total };
}
const some = (t, no) => (no ? `${t} + ${no} not filled in` : t);
export const kgText = (l) => (!l.n ? '–' : l.noKg === l.n ? 'not filled in' : some(`${Math.round(l.kg * 10) / 10} kg`, l.noKg));
export const kwText = (l) => (!l.n ? '–' : l.noW === l.n ? 'not filled in' : some(`${(l.w / 1000).toFixed(1)} kW`, l.noW));
/** One line for the side panels. */
export const loadText = (l) => (!l.n ? '–' : l.noKg === l.n && l.noW === l.n ? 'not filled in' : `${kgText(l)} · ${kwText(l)}`);
