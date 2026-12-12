// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProject, roomArea, roomPolygon, pointInPolygon } from './project.js';
import { autoSeating } from './seating.js';

const proj = (over = {}) => {
  const p = createProject({ pax: 400 });
  p.venue = { ...p.venue, width: 40, length: 28, ...over };
  return p;
};

test('banquet: 400 pax → 40 tables, fits a 40 × 28 m room', () => {
  const s = autoSeating(proj());
  assert.equal(s.units.length, 40);
  assert.equal(s.fits, true);
  assert.ok(s.capacity >= 400);
});

test('pax has no upper limit; too many shows as not fitting', () => {
  const p = proj();
  p.info.pax = 5000;
  const s = autoSeating(p);
  assert.equal(s.fits, false);
  assert.ok(s.short > 0);
});

test('tables never overlap the stage or a pillar', () => {
  const p = proj();
  p.items.push({ id: 'x', type: 'pillar', x: 12, y: 14, w: 0.8, h: 0.8, rot: 0 });
  const s = autoSeating(p);
  for (const u of s.units) {
    assert.ok(!(u.y < 6 + 2.5 && Math.abs(u.x - 20) < 7), 'table too close to stage');
    assert.ok(Math.hypot(u.x - 12, u.y - 14) > 1, 'table on pillar');
  }
});

test('no seats beside the stage: all start in front of it', () => {
  for (const seating of ['banquet', 'theatre', 'classroom', 'cocktail']) {
    const p = proj({ seating });
    for (const u of autoSeating(p).units) assert.ok(u.y > 6 + 2.5, seating + ' unit beside stage at y=' + u.y);
  }
});

test('L-shape room: area and seats stay inside', () => {
  const p = proj({ shape: 'L', cutWidth: 10, cutLength: 8 });
  assert.equal(roomArea(p.venue), 40 * 28 - 10 * 8);
  const poly = roomPolygon(p.venue);
  for (const u of autoSeating(p).units) assert.ok(pointInPolygon(u.x, u.y, poly));
});

test('theatre counts chairs one per person', () => {
  const p = proj({ seating: 'theatre' });
  p.info.pax = 300;
  const s = autoSeating(p);
  assert.equal(s.units.length, 300);
});
