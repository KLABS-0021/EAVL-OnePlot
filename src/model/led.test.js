import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wallSpec, tvWidth } from './led.js';

const lib = [
  { id: 'big', panelW: 1000, panelH: 500, pitch: 3.91, weight: 14, power: 400 },
  { id: 'sq', panelW: 500, panelH: 500, pitch: 3.91, weight: 7.5, power: 200 },
];

test('8 × 9 of 1000×500 → 8 × 4.5 m, 2048 × 1152 px', () => {
  const s = wallSpec({ libId: 'big', cols: 8, rows: 9, strips: [] }, lib);
  assert.equal(s.widthM, 8);
  assert.equal(s.heightM, 4.5);
  assert.equal(s.pxW, 2048);
  assert.equal(s.pxH, 1152);
  assert.equal(s.panels[0].count, 72);
  assert.equal(s.weight, 1008);
  assert.equal(s.power, 28800);
  assert.equal(s.warnings.length, 0);
});

test('adding a 500×500 strip on the left and right', () => {
  const s = wallSpec({ libId: 'big', cols: 8, rows: 9, strips: [{ side: 'left', libId: 'sq' }, { side: 'right', libId: 'sq' }] }, lib);
  assert.equal(s.widthM, 9);
  assert.equal(s.pxW, 2048 + 128 * 2);
  assert.equal(s.panels.find((p) => p.lib.id === 'sq').count, 18);
});

test('a top strip spans the full width', () => {
  const s = wallSpec({ libId: 'big', cols: 4, rows: 2, strips: [{ side: 'top', libId: 'sq' }] }, lib);
  assert.equal(s.heightM, 1.5);
  assert.equal(s.panels.find((p) => p.lib.id === 'sq').count, 8);
});

test('a strip that does not fit exactly gives a warning', () => {
  const s = wallSpec({ libId: 'sq', cols: 3, rows: 3, strips: [{ side: 'right', libId: 'big' }] }, lib.map((l) => (l.id === 'big' ? { ...l, panelW: 500, panelH: 1000 } : l)));
  assert.ok(s.warnings.length > 0);
});

test('a 65" TV is about 1.44 m wide', () => {
  assert.equal(tvWidth(65), 1.44);
});

test('Echelon P2.9 panels: 8 x 9 of 1000x500 = 2688 x 1512 px, missing weight warned', () => {
  const lib = [
    { id: 'a', model: 'P2.9 1000×500', panelW: 1000, panelH: 500, pitch: 2.976, weight: '', power: '' },
    { id: 'b', model: 'P2.9 500×500', panelW: 500, panelH: 500, pitch: 2.976, weight: '', power: '' },
  ];
  const s = wallSpec({ libId: 'a', cols: 8, rows: 9, strips: [{ side: 'left', libId: 'b' }, { side: 'right', libId: 'b' }] }, lib);
  assert.equal(s.widthM, 9); assert.equal(s.heightM, 4.5);
  assert.equal(s.pxW, 3024); assert.equal(s.pxH, 1512);
  assert.ok(s.warnings.some((w) => w.includes('Weight / power')));
});
