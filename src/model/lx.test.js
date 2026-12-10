import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expandFixtures, computePatch, rangeLabel, pinAndSet } from './lx.js';

const lib = [
  { id: 'beam', brand: 'Generic', model: 'Beam', type: 'Moving Head Beam', modes: [{ name: 'Std', ch: 16 }, { name: 'Ext', ch: 20 }] },
  { id: 'par', brand: 'Generic', model: 'PAR', type: 'PAR', modes: [{ name: '8ch', ch: 8 }] },
];
const lx = {
  groups: [
    { id: 'g1', lib: 'beam', mode: 0, qty: 8, prefix: 'MH BEAM', fid: 101, u: 1, pos: '' },
    { id: 'g2', lib: 'beam', mode: 1, qty: 4, prefix: 'MH BEAM', fid: 109, u: 1, pos: '' },
    { id: 'g3', lib: 'par', mode: 0, qty: 2, prefix: 'PAR', fid: 301, u: 2, pos: '' },
  ],
  placed: {},
};

test('names continue across groups with the same prefix', () => {
  const fx = expandFixtures(lx, lib);
  assert.equal(fx.length, 14);
  assert.equal(fx[0].name, 'MH BEAM 01');
  assert.equal(fx[8].name, 'MH BEAM 09');
  assert.equal(fx[8].ch, 20);
  assert.equal(fx[12].name, 'PAR 01');
});

test('auto addressing: B01 = 001-016, B02 = 017-032, each universe starts at 001', () => {
  const fx = expandFixtures(lx, lib);
  const { res, clash } = computePatch(fx, {});
  assert.equal(rangeLabel(res['g1:0']), 'U1 / 001–016');
  assert.equal(rangeLabel(res['g1:1']), 'U1 / 017–032');
  assert.equal(rangeLabel(res['g2:0']), 'U1 / 129–148');
  assert.equal(rangeLabel(res['g3:0']), 'U2 / 001–008');
  assert.equal(clash.size, 0);
});

test('a typed address that overlaps is allowed but flagged', () => {
  const fx = expandFixtures(lx, lib);
  const { res, clash } = computePatch(fx, { 'g1:0': { u: 1, a: 1 }, 'g3:1': { u: 1, a: 10 } });
  assert.equal(res['g3:1'].a, 10);
  assert.ok(clash.has('g3:1'));
  assert.ok(clash.has('g1:0'));
  assert.equal(clash.size, 2);
});

test('auto addresses skip around a typed address', () => {
  const fx = expandFixtures(lx, lib);
  const { res, clash } = computePatch(fx, { 'g1:0': { u: 1, a: 100 } });
  assert.equal(res['g1:1'].a, 1);
  assert.equal(clash.size, 0);
});

test('a universe that is full reports the fixtures that do not fit', () => {
  const big = { groups: [{ id: 'g', lib: 'beam', mode: 0, qty: 33, prefix: 'B', fid: 1, u: 1 }], placed: {} };
  const { res, clash } = computePatch(expandFixtures(big, lib), {});
  assert.equal(res['g:31'].end, 512);
  assert.equal(res['g:32'].a, null);
  assert.ok(clash.has('g:32'));
});

test('typing an address keeps every other fixture where it is and shows the clash', () => {
  const fx = expandFixtures(lx, lib);
  const addr = pinAndSet(fx, {}, 'g1:1', { u: 1, a: 5 });
  const { res, clash } = computePatch(fx, addr);
  assert.equal(res['g1:0'].a, 1);   // MH BEAM 01 stays at 001
  assert.equal(res['g1:1'].a, 5);   // MH BEAM 02 typed as 005
  assert.equal(res['g1:1'].manual, true);
  assert.equal(res['g1:0'].manual, false);
  assert.ok(clash.has('g1:0') && clash.has('g1:1'));
});
