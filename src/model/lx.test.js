import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expandFixtures, computePatch, rangeLabel, pinAndSet, repatchGroup } from './lx.js';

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

test('a full universe carries on in the next one', () => {
  const big = { groups: [{ id: 'g', lib: 'beam', mode: 0, qty: 33, prefix: 'B', fid: 1, u: 1 }], placed: {} };
  const { res, clash } = computePatch(expandFixtures(big, lib), {});
  assert.equal(res['g:31'].end, 512);
  assert.deepEqual([res['g:32'].u, res['g:32'].a], [2, 1]);
  assert.equal(clash.size, 0);
});

test('after one address is typed, a new universe or mode for the group still works', () => {
  const two = { groups: [{ id: 'g', lib: 'beam', mode: 0, qty: 3, prefix: 'B', fid: 1, u: 1 }], placed: {} };
  let addr = pinAndSet(expandFixtures(two, lib), {}, 'g:0', { u: 1, a: 100 });
  two.groups[0].u = 3;
  addr = repatchGroup(expandFixtures(two, lib), addr, 'g', 'u');
  assert.ok(Object.values(computePatch(expandFixtures(two, lib), addr).res).every((r) => r.u === 3));
  const wide = [{ key: 'g:0', gid: 'g', ch: 40, u: 1 }, { key: 'g:1', gid: 'g', ch: 40, u: 1 }, { key: 'h:0', gid: 'h', ch: 16, u: 1 }];
  const kept = repatchGroup(wide, { 'g:0': { u: 1, a: 1, edited: true }, 'g:1': { u: 1, a: 17 }, 'h:0': { u: 1, a: 33 } }, 'g', 'mode');
  const p = computePatch(wide, kept);
  assert.equal(p.clash.size, 0); assert.equal(p.res['g:0'].a, 1);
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

test('new fixtures park above the room, one row per type, never on top of each other', async () => {
  const { parkUnplaced } = await import('./lx.js');
  const library = [
    { id: 'b', model: 'Beam', type: 'Moving Head Beam', modes: [{ name: '16', ch: 16 }] },
    { id: 'w', model: 'Wash', type: 'Moving Head Wash', modes: [{ name: '21', ch: 21 }] },
  ];
  let lx = { groups: [{ id: 'g1', lib: 'b', mode: 0, qty: 3, prefix: 'MH BEAM', fid: 101, u: 1 }], placed: {}, addr: {}, trusses: [] };
  lx = { ...lx, placed: parkUnplaced(lx, library) };
  const beams = Object.values(lx.placed);
  assert.ok(beams.every((p) => p.y < 0 && p.pos === 'Parking'));
  assert.deepEqual(beams.map((p) => p.x), [0.6, 1.8, 3]);
  // add a wash group and 2 more beams: washes get their own row, new beams continue the beam row
  lx = { ...lx, groups: [{ ...lx.groups[0], qty: 5 }, { id: 'g2', lib: 'w', mode: 0, qty: 2, prefix: 'MH WASH', fid: 201, u: 1 }] };
  lx = { ...lx, placed: parkUnplaced(lx, library) };
  const p = lx.placed;
  assert.equal(p['g1:3'].y, p['g1:0'].y);
  assert.deepEqual([p['g1:3'].x, p['g1:4'].x], [4.2, 5.4]);
  assert.ok(p['g2:0'].y < p['g1:0'].y);
  const spots = Object.values(p).map((q) => `${q.x},${q.y}`);
  assert.equal(new Set(spots).size, spots.length);
});

test('arrange lights in a row / column with exact spacing, alternating or grouping types', async () => {
  const { arrangeLine } = await import('./lx.js');
  const items = [
    { key: 'b1', type: 'Beam', x: 2.3, y: 4.1 }, { key: 'w1', type: 'Wash', x: 3.1, y: 3.6 },
    { key: 'b2', type: 'Beam', x: 5.2, y: 4.4 }, { key: 'w2', type: 'Wash', x: 7.9, y: 4.0 }, { key: 'b3', type: 'Beam', x: 9, y: 3.9 },
  ];
  const keep = arrangeLine(items, { dir: 'h', gap: 1.5 });
  assert.deepEqual(['b1', 'w1', 'b2', 'w2', 'b3'].map((k) => keep[k].x), [2.3, 3.8, 5.3, 6.8, 8.3]);
  assert.ok(Object.values(keep).every((p) => p.y === 4.1));
  const grp = arrangeLine(items, { dir: 'h', gap: 1, order: 'group' });
  assert.deepEqual(['b1', 'b2', 'b3', 'w1', 'w2'].map((k) => grp[k].x), [2.3, 3.3, 4.3, 5.3, 6.3]);
  const alt = arrangeLine([...items].reverse(), { dir: 'h', gap: 1, order: 'alternate' });
  assert.deepEqual(['b1', 'w1', 'b2', 'w2', 'b3'].map((k) => alt[k].x), [2.3, 3.3, 4.3, 5.3, 6.3]);
  const col = arrangeLine(items, { dir: 'v', gap: 2 });
  assert.ok(Object.values(col).every((p) => p.x === 3.1));
  assert.deepEqual(['w1', 'b3', 'w2', 'b1', 'b2'].map((k) => col[k].y), [3.6, 5.6, 7.6, 9.6, 11.6]);
});
