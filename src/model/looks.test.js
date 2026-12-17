import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roleOf, designLooks, FRONT_WHITE, LOOK_PALETTES } from './looks.js';
import { buildRig, PRESETS } from './presets.js';

const venue = { width: 30, length: 20, stage: { w: 12, d: 6 } };
const LIB = [
  { id: 'eavl-als-beam-350', type: 'Moving Head Hybrid', modes: [{ ch: 16 }], optics: { style: 'single', zoom: [3, 40], prisms: [3, 8], modes: true } },
  { id: 'eavl-junpro-beam-230', type: 'Moving Head Beam', modes: [{ ch: 16 }] },
  { id: 'eavl-als-k10', type: 'Moving Head Wash', modes: [{ ch: 21 }] },
  { id: 'eavl-als-dotline', type: 'LED Bar', modes: [{ ch: 1 }] },
  { id: 'eavl-als-pixel-line-ip', type: 'LED Bar', modes: [{ ch: 1 }] },
  { id: 'eavl-generic-led-par', type: 'PAR', modes: [{ ch: 8 }] },
];

test('lights get the right job from where they hang', () => {
  const trusses = [{ name: 'Ladder SR 1', kind: 'tower', side: true }, { name: 'US TRUSS', kind: 'straight' }, { name: 'Side totem SR 1', kind: 'tower', aud: true }];
  const wash = { type: 'PAR', lib: {} };
  assert.equal(roleOf({ ...wash, placed: { x: 15, y: 9, pos: 'FOH' } }, trusses, venue), 'front');
  assert.equal(roleOf({ ...wash, placed: { x: 15, y: 1, pos: 'US TRUSS' } }, trusses, venue), 'back');
  assert.equal(roleOf({ ...wash, placed: { x: 8, y: 3, pos: 'Ladder SR 1' } }, trusses, venue), 'side');
  assert.equal(roleOf({ ...wash, placed: { x: 0.4, y: 12, pos: 'Floor' } }, trusses, venue), 'wall');
  assert.equal(roleOf({ ...wash, placed: { x: 1, y: 12, pos: 'Side totem SR 1' } }, trusses, venue), 'aud');
  assert.equal(roleOf({ type: 'Moving Head Beam', placed: { x: 15, y: 1, pos: 'US TRUSS' } }, trusses, venue), 'beam');
  assert.equal(roleOf({ type: 'LED Bar', placed: { x: 15, y: 1, pos: 'US TRUSS' } }, trusses, venue), 'bar');
});

test('designed looks: warm white front light, no beams in the speech, movement only where it belongs', () => {
  const lights = [
    { key: 'f', role: 'front', lib: {}, ax: 15, ay: 5 }, { key: 'b', role: 'back', lib: {}, ax: 15, ay: 4 },
    { key: 'm1', role: 'beam', lib: LIB[0], ax: 12, ay: 8 }, { key: 'm2', role: 'beam', lib: LIB[0], ax: 18, ay: 8 },
  ];
  const pal = LOOK_PALETTES[0];
  const { looks, start } = designLooks(lights, pal, { partyMove: 'fan', idBase: 'x' });
  assert.deepEqual(looks.map((l) => l.name), ['Walk-in', 'Speech', 'Show', 'Party']);
  assert.equal(start.name, 'Show');
  const by = Object.fromEntries(looks.map((l) => [l.name, l.state]));
  assert.equal(by.Show.f.color, FRONT_WHITE);
  assert.equal(by.Show.b.color, pal.a);
  assert.equal(by.Speech.m1.intensity, 0);
  assert.equal(by.Show.m1.mode, 'beam');
  assert.equal(by.Show.m1.move, undefined);
  assert.equal(by.Party.m1.move.type, 'fan');
  assert.notEqual(by.Party.m1.color, by.Party.m2.color);
  assert.equal(by.Party.f.move, undefined);
});

test('presets open on the Show look with front light in white, not colour', () => {
  const gala = PRESETS.find((p) => p.id === 'gala');
  const r = buildRig(gala, { venue, library: LIB });
  assert.equal(r.looks.length, 4);
  assert.equal(r.looks.find((l) => l.id === r.current).name, 'Show');
  const pars = r.groups.find((g) => g.lib === 'eavl-generic-led-par');
  const s = r.state[`${pars.id}:0`];
  assert.equal(s.color, FRONT_WHITE);
  Object.values(r.state).forEach((q) => assert.ok(q.ax !== undefined && q.ay !== undefined));
  const talk = buildRig(PRESETS.find((p) => p.id === 'talk'), { venue, library: LIB });
  assert.equal(talk.looks.length, 3); // no party look for a talk
});
