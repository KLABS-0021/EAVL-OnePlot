import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tidyProject, stageFits, fitStage, trussLoad } from './tidy.js';
import { createProject } from './project.js';
import { buildRig, PRESETS, mixEven } from './presets.js';
import { lookState } from './showlight.js';
import { computePatch, expandFixtures } from './lx.js';
import { snapSteps } from './items.js';

const T = (id, name, x, y, len, o = {}) => ({ id, name, x, y, len, angle: 0, trim: 6, kind: 'straight', ...o });
const base = (trusses, placed) => { const p = createProject({}); return tidyProject(null, { ...p, lx: { ...p.lx, trusses, placed } }); };
const lib = ['eavl-als-beam-350', 'eavl-junpro-beam-230', 'eavl-als-k10', 'eavl-als-dotline', 'eavl-als-pixel-line-ip', 'eavl-generic-led-par'].map((id) => ({ id, brand: '', model: id, type: /beam/.test(id) ? 'Moving Head Beam' : /k10/.test(id) ? 'Moving Head Wash' : /par/.test(id) ? 'PAR' : 'LED Bar', modes: [{ name: 'm', ch: /k10/.test(id) ? 21 : 16 }] }));

test('two trusses with the same name keep their own lights', () => {
  const p = base([T('a', 'Truss', 5, 2, 10), T('b', 'Truss', 5, 9, 10)], { 'g:0': { x: 6, y: 2, pos: 'Truss' }, 'g:1': { x: 6, y: 9, pos: 'Truss' } });
  assert.equal(p.lx.placed['g:0'].tid, 'a'); assert.equal(p.lx.placed['g:1'].tid, 'b');
  const q = tidyProject(p, { ...p, lx: { ...p.lx, trusses: [p.lx.trusses[1]] } }); // delete a
  assert.equal(q.lx.placed['g:0'].pos, 'Floor'); assert.equal(q.lx.placed['g:1'].pos, 'Truss');
});
test('a shorter truss keeps its lights on it, a lower tower too', () => {
  const p = base([T('a', 'A', 5, 2, 10), T('t', 'Tower', 3, 3, 0.3, { kind: 'tower', trim: 4 })], { 'g:0': { x: 6, y: 2, pos: 'A' }, 'g:1': { x: 14.6, y: 2, pos: 'A' }, 'g:2': { x: 3, y: 3, pos: 'Tower' }, 'g:3': { x: 3, y: 3, pos: 'Tower' }, 'g:4': { x: 3, y: 3, pos: 'Tower' } });
  const hs = ['g:2', 'g:3', 'g:4'].map((k) => p.lx.placed[k].h); assert.equal(new Set(hs).size, 3); assert.ok(Math.max(...hs) <= 4);
  const q = tidyProject(p, { ...p, lx: { ...p.lx, trusses: [{ ...p.lx.trusses[0], len: 6 }, { ...p.lx.trusses[1], trim: 2 }] } });
  assert.ok(q.lx.placed['g:1'].x <= 11 && q.lx.placed['g:0'].x > 5);
  const h2 = ['g:2', 'g:3', 'g:4'].map((k) => q.lx.placed[k].h); assert.ok(Math.max(...h2) <= 2 && new Set(h2).size === 3);
});
test('floor lights on the stage rise with it', () => {
  const p = base([], { 'g:0': { x: 15, y: 2, pos: 'Floor', h: 1.3 }, 'g:1': { x: 15, y: 15, pos: 'Floor', h: 0.4 } });
  const q = tidyProject(p, { ...p, view3d: { ...p.view3d, stageH: 1.6 } });
  assert.equal(q.lx.placed['g:0'].h, 1.9); assert.equal(q.lx.placed['g:1'].h, 0.4);
});
test('steps stay on the edge of a wider or deeper stage', () => {
  const p = base([], {}); const n = p.items.filter((i) => i.type === 'steps'); assert.ok(n.length);
  const q = tidyProject(p, { ...p, venue: { ...p.venue, stage: { ...p.venue.stage, w: 18, d: 8 } } });
  q.items.filter((i) => i.type === 'steps').forEach((s) => { const at = snapSteps(q.venue, s, s.x, s.y); assert.ok(Math.hypot(at.x - s.x, at.y - s.y) < 0.02); });
  assert.notDeepEqual(q.items.filter((i) => i.type === 'steps').map((s) => [s.x, s.y]), n.map((s) => [s.x, s.y]));
});
test('a stage bigger than the room is noticed and can be fitted', () => {
  const v = { ...createProject({}).venue }; assert.ok(stageFits(v));
  const narrow = { ...v, width: 10 }; assert.ok(!stageFits(narrow)); assert.ok(stageFits(fitStage(narrow)));
});
test('truss load', () => {
  const t = { id: 'a', name: 'A', limit: 50 }, f = (w) => ({ weight: w, placed: { tid: 'a', pos: 'A' } });
  assert.deepEqual(trussLoad(t, [f(30), f(30), f(0)]), { n: 3, kg: 60, missing: 1, limit: 50, over: true });
});
test('lights added after a look was saved stay off in it', () => {
  const s = lookState({ auto: true, state: { a: { intensity: 80 } } }, [{ key: 'a' }, { key: 'b' }], { b: { ax: 3, ay: 4, color: '#fff' } });
  assert.equal(s.a.intensity, 80); assert.equal(s.b.intensity, 0); assert.equal(s.b.ax, 3);
  assert.equal(lookState({ state: {} }, [{ key: 'b' }]).b, undefined);
});
test('models are mixed evenly, never bunched at one end', () => {
  const l = mixEven([...Array(8).fill({ lib: 'B' }), ...Array(4).fill({ lib: 'W' })]).map((x) => x.lib).join('');
  assert.ok(!/BBB/.test(l), l); assert.equal(l.length, 12);
});
test('every preset: all lights inside the room and addressed, in small and big rooms', () => {
  for (const pr of PRESETS) for (const [w, l, sw, sd] of [[10, 8, 6, 3], [30, 20, 12, 6]]) for (const style of ['even', 'grouped', 'vshape', 'stagger']) {
    const venue = { shape: 'rect', width: w, length: l, stage: { w: sw, d: sd, shape: 'rect' } };
    const r = buildRig(pr, { venue, library: lib, style });
    const id = `${pr.id} ${w} ${style}`;
    Object.values(r.placed).forEach((p) => assert.ok(p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= l, id));
    r.trusses.forEach((t) => { if (t.kind === 'straight' || t.kind === 'goalpost') { const a = (t.angle * Math.PI) / 180, ex = t.x + Math.cos(a) * t.len, ey = t.y + Math.sin(a) * t.len; assert.ok(ex >= 0 && ex <= w && ey >= 0 && ey <= l && t.x >= 0 && t.x <= w && t.y >= 0 && t.y <= l, `${id} ${t.name}`); } });
    const lx = { groups: r.groups, placed: r.placed }; assert.equal(computePatch(expandFixtures(lx, lib)).clash.size, 0, id);
  }
});
