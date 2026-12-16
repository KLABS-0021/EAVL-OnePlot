// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProject, roomPolygon, stageParts } from './project.js';
import { newUnderlay, applyScale, snapOrtho, finishTrace, wallLengths } from './trace.js';
import { autoSeating, layoutFor } from './seating.js';

test('scale: two points 10 m apart on the plan become 10 m', () => {
  const p = createProject();
  let u = newUnderlay(p.venue, { src: 'x', wPx: 2000, hPx: 1000 });
  assert.equal(u.w, 30);
  u = applyScale(u, [2, 2], [7, 2], 10); // measured 5 m, really 10 m
  assert.equal(u.w, 60);
  assert.equal(u.x, -2);
  assert.ok(u.scaled);
});

test('tracing snaps straight walls and makes a custom room from 0,0', () => {
  assert.deepEqual(snapOrtho([0, 0], [10, 0.4]), [10, 0]);
  const p = finishTrace(createProject(), [[2, 3], [22, 3], [22, 13], [12, 13], [12, 18], [2, 18]]);
  assert.equal(p.venue.shape, 'custom');
  assert.deepEqual(roomPolygon(p.venue)[0], [0, 0]);
  assert.equal(p.venue.width, 20);
  assert.equal(p.venue.length, 15);
  assert.deepEqual(wallLengths(p.venue.points), [20, 10, 10, 5, 10, 15]);
});

test('room shapes, T-stage and steps', () => {
  const p = createProject();
  ['T', 'U', 'round'].forEach((shape) => assert.ok(roomPolygon({ ...p.venue, shape }).length >= 8));
  assert.equal(p.items.filter((i) => i.type === 'steps').length, 2);
  const t = stageParts({ ...p.venue, stage: { ...p.venue.stage, shape: 'T', runW: 2, runD: 6 } });
  assert.equal(t.length, 2);
  assert.equal(t[1].h, 6);
});

test('seating spacing and new layouts', () => {
  const p = createProject({ pax: 300 });
  const a = autoSeating(p).units.length;
  const wide = { ...p, venue: { ...p.venue, seatOpts: { banquet: { dx: 3.6, dy: 3.6 } } } };
  assert.equal(layoutFor(wide.venue).dx, 3.6);
  assert.ok(autoSeating(wide).capacity < autoSeating(p).capacity);
  assert.equal(a, Math.min(30, autoSeating(p).capacity / 10));
  const u = autoSeating({ ...p, info: { ...p.info, pax: 30 }, venue: { ...p.venue, seating: 'ushape' } });
  assert.equal(u.units.length, 10);
  const cab = autoSeating({ ...p, venue: { ...p.venue, seating: 'cabaret' } });
  assert.ok(cab.arc);
  assert.equal(cab.units.length, Math.min(50, cab.capacity / 6));
});
