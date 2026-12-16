// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProject } from './project.js';
import { PRESETS, buildRig, STYLES } from './presets.js';

const LIB = [
  { id: 'eavl-als-beam-350', brand: 'ALS', model: 'Beam 350', type: 'Moving Head Hybrid', modes: [{ ch: 16 }], weight: 18, power: 450 },
  { id: 'eavl-junpro-beam-230', brand: 'Jun Pro', model: 'Beam 230', type: 'Moving Head Beam', modes: [{ ch: 16 }] },
  { id: 'eavl-als-k10', brand: 'ALS', model: 'K10', type: 'Moving Head Wash', modes: [{ ch: 21 }] },
  { id: 'eavl-als-dotline', brand: 'ALS', model: 'Dotline', type: 'LED Bar', modes: [{ ch: 1 }] },
  { id: 'eavl-als-pixel-line-ip', brand: 'ALS', model: 'Pixel Line IP', type: 'LED Bar', modes: [{ ch: 1 }] },
  { id: 'eavl-generic-led-par', brand: 'Generic', model: 'LED PAR', type: 'PAR', modes: [{ ch: 8 }] },
];

test('every preset builds in every style, with every light placed inside the room', () => {
  assert.equal(PRESETS.length, 15);
  const p = createProject();
  p.venue.width = 30; p.venue.length = 24;
  for (const pr of PRESETS) for (const [style] of STYLES) {
    const r = buildRig(pr, { venue: p.venue, library: LIB, style });
    const total = pr.specs.reduce((a, s) => a + s[1], 0);
    assert.equal(Object.keys(r.placed).length, total, `${pr.id} ${style}`);
    Object.values(r.placed).forEach((q) => { assert.ok(q.x >= 0 && q.x <= 30 && q.y >= 0 && q.y <= 24, `${pr.id} ${style} ${q.x},${q.y}`); });
  }
});

test('gala summary: counts, DMX universes, weight from the library', () => {
  const p = createProject();
  const r = buildRig(PRESETS.find((x) => x.id === 'gala'), { venue: p.venue, library: LIB });
  assert.equal(r.summary.total, 22);
  assert.equal(r.summary.ch, 8 * 16 + 8 * 21 + 6 * 8);
  assert.equal(r.summary.universes, 1);
  assert.equal(r.summary.kg, 144);
  assert.equal(r.trusses.length, 2);
  const shuffled = buildRig(PRESETS.find((x) => x.id === 'gala'), { venue: p.venue, library: LIB, seed: 3 });
  assert.notDeepEqual(Object.values(shuffled.state)[0].color, undefined);
});
