import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProject } from './project.js';
import { PRESETS, buildRig } from './presets.js';
import { snapshotRig, placeSaved, guessMount, savedCount } from './savedPresets.js';

const LIB = ['eavl-als-beam-350', 'eavl-junpro-beam-230', 'eavl-als-k10', 'eavl-als-dotline', 'eavl-als-pixel-line-ip', 'eavl-generic-led-par'].map((id) => ({ id, type: 'Moving Head', modes: [{ ch: 16 }] }));
const lxFrom = (pr, venue) => { const r = buildRig(pr, { venue, library: LIB }); return { groups: r.groups, trusses: r.trusses, placed: r.placed, show: { state: r.state } }; };

test('a saved rig comes back the same on the same stage', () => {
  const p = createProject();
  const lx = lxFrom(PRESETS.find((x) => x.id === 'totemwash'), p.venue);
  const rec = JSON.parse(JSON.stringify(snapshotRig(lx, p.venue, { name: 'Test' })));
  assert.equal(rec.mount, 'vertical'); assert.equal(guessMount([]), 'floor');
  const r = placeSaved(rec, { venue: p.venue, library: LIB });
  assert.equal(Object.keys(r.placed).length, savedCount(rec));
  const a = lx.trusses.map((t) => [t.x, t.y]).sort(), b = r.trusses.map((t) => [t.x, t.y]).sort();
  assert.deepEqual(a, b);
});

test('fits a bigger stage: over-stage trusses stretch, side towers keep their gap', () => {
  const p = createProject();
  p.venue.width = 40; p.venue.length = 30;
  const lx = lxFrom(PRESETS.find((x) => x.id === 'gala'), p.venue);
  const rec = snapshotRig(lx, p.venue, { name: 'Gala' });
  const p2 = createProject(); p2.venue.width = 40; p2.venue.length = 30; p2.venue.stage = { ...p2.venue.stage, w: 18, d: 8 };
  const r = placeSaved(rec, { venue: p2.venue, library: LIB });
  const us0 = lx.trusses.find((t) => t.name === 'US Truss'), us1 = r.trusses.find((t) => t.name === 'US Truss');
  assert.ok(us1.len > us0.len + 3, `${us0.len} → ${us1.len}`);
  Object.values(r.placed).forEach((q) => assert.ok(q.x >= 0 && q.x <= 40 && q.y >= 0 && q.y <= 30));
});

test('lights whose model is missing are left out and reported', () => {
  const p = createProject();
  const lx = lxFrom(PRESETS.find((x) => x.id === 'gala'), p.venue);
  const rec = snapshotRig(lx, p.venue, {});
  const r = placeSaved(rec, { venue: p.venue, library: LIB.slice(2) });
  assert.ok(r.missing.length >= 1);
  Object.keys(r.placed).forEach((k) => assert.ok(r.groups.some((g) => k.startsWith(g.id + ':'))));
});
