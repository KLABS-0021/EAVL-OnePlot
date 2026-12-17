import { test } from 'node:test';
import assert from 'node:assert/strict';
import { delayTimes, cableLength, splAt, conePath } from './sound.js';

const lib = [
  { id: 'la', type: 'Line array' },
  { id: 'dl', type: 'Delay' },
  { id: 'sub', type: 'Subwoofer' },
];

test('delay time = distance to nearest main PA ÷ 343 m/s', () => {
  const items = [
    { id: 'L', kind: 'speaker', libId: 'la', x: 5, y: 5 },
    { id: 'R', kind: 'speaker', libId: 'la', x: 25, y: 5 },
    { id: 'S', kind: 'speaker', libId: 'sub', x: 6, y: 6 },
    { id: 'D', kind: 'speaker', libId: 'dl', x: 5, y: 22.15 },
  ];
  const d = delayTimes(items, lib).D;
  assert.equal(d.from, 'L');
  assert.equal(d.metres, 17.2);
  assert.equal(d.ms, 50); // 17.15 m ≈ 50 ms (about 2.9 ms per metre)
});

test('no main PA → no delay time', () => {
  const d = delayTimes([{ id: 'D', kind: 'speaker', libId: 'dl', x: 1, y: 1 }], lib).D;
  assert.equal(d, null);
});

test('cable length adds up every segment', () => {
  assert.equal(cableLength([{ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 3, y: 10 }]), 11);
});

test('level drops 6 dB per doubling of distance', () => {
  assert.equal(splAt(130, 1), 130);
  assert.equal(splAt(130, 2), 124);
  assert.equal(splAt(130, 4), 118);
});

test('cone path starts at the speaker', () => {
  assert.ok(conePath(10, 5, 0, 90, 20).startsWith('M10 5'));
});
