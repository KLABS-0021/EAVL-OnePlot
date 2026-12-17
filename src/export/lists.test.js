import { test } from 'node:test';
import assert from 'node:assert/strict';
import { patchRows, lxEquipment, soundEquipment, wirelessRows, ledSheet } from './lists.js';
import { computePatch } from '../model/lx.js';

const fx = (key, name, ch, libId = 'beam', pos = 'US Truss') => ({ key, name, fid: Number(key.split(':')[1]) + 101, model: 'Brand Beam', mode: 'Std', ch, libId, type: 'Moving head beam', u: 1, pos, weight: 20, power: 400 });

test('patch list is sorted by universe and address and shows ranges', () => {
  const fixtures = [fx('g:0', 'MH 01', 16), fx('g:1', 'MH 02', 16)];
  const patch = computePatch(fixtures, { 'g:1': { u: 1, a: 1, edited: true } });
  const rows = patchRows(fixtures, patch);
  assert.equal(rows[0].name, 'MH 02');
  assert.equal(rows[0].range, '001-016');
  assert.equal(rows[1].range, '017-032');
  assert.equal(rows[1].pos, 'US Truss');
});

test('lighting equipment groups by model with totals', () => {
  const eq = lxEquipment([fx('g:0', 'a', 16), fx('g:1', 'b', 16), fx('g:2', 'c', 16)]);
  assert.equal(eq.rows.length, 1);
  assert.equal(eq.rows[0].qty, 3);
  assert.equal(eq.weight, 60);
  assert.equal(eq.power, 1200);
});

test('sound equipment, cables and wireless list', () => {
  const lib = [{ id: 'la', brand: 'X', model: 'LA10', type: 'Line array', weight: 30, power: 500 }];
  const sound = {
    items: [
      { kind: 'speaker', libId: 'la' }, { kind: 'speaker', libId: 'la' },
      { kind: 'mic', micType: 'Wired' }, { kind: 'mic', micType: 'Handheld wireless', name: 'MC' }, { kind: 'mic', micType: 'Headset wireless' },
      { kind: 'console', brand: 'Midas', model: 'M32' },
    ],
    cables: [{ name: 'Cable 1', len: 25.9 }, { name: 'Cable 2', len: 10 }],
  };
  const eq = soundEquipment(sound, lib);
  assert.equal(eq.rows.find((r) => r.item === 'X LA10').qty, 2);
  assert.equal(eq.weight, 60);
  assert.equal(eq.cableTotal, 35.9);
  assert.ok(eq.rows.some((r) => r.item === 'Midas M32'));
  const w = wirelessRows(sound);
  assert.deepEqual(w.map((r) => r.name), ['MC', 'Headset wireless 2']);
});

test('LED sheet totals panels across walls and flags missing weight', () => {
  const lib = [{ id: 'a', model: 'P2.9 1000x500', panelW: 1000, panelH: 500, pitch: 2.976, weight: '', power: '' }];
  const led = { walls: [{ name: 'Main', libId: 'a', cols: 8, rows: 9, strips: [] }, { name: 'Side', libId: 'a', cols: 2, rows: 4, strips: [] }], screens: [{ name: 'S1', size: 55, use: 'DSM', mount: 'Stand' }] };
  const s = ledSheet(led, lib);
  assert.equal(s.panels[0].qty, 80);
  assert.equal(s.walls[0].px, '2688 x 1512');
  assert.deepEqual(s.missing, ['P2.9 1000x500']);
  assert.equal(s.tvs[0].qty, 1);
});
