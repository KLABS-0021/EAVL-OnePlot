import test from 'node:test';
import assert from 'node:assert/strict';
import { smartSnap } from './guides.js';

const box = (x, y, hw = 0.5, hh = 0.5, extra = {}) => ({ x, y, hw, hh, ...extra });

test('snaps to the same centre line as a nearby item', () => {
  const r = smartSnap(box(5.12, 9), [box(5, 2)], { tol: 0.2 });
  assert.equal(r.x, 5);
  assert.ok(r.guides.some((g) => g.dir === 'v' && g.at === 5));
});
test('snaps to the room centre line', () => {
  const r = smartSnap(box(10.1, 4), [], { centreX: 10, tol: 0.2 });
  assert.equal(r.x, 10);
  assert.equal(r.guides[0].kind, 'centre');
});
test('equal gaps between two neighbours', () => {
  const r = smartSnap(box(5.1, 3), [box(2, 3), box(8, 3)], { tol: 0.2 });
  assert.equal(r.x, 5);
  assert.ok(r.guides.some((g) => g.kind === 'gap'));
});
test('mirror spot of a speaker across the centre line', () => {
  const r = smartSnap(box(15.1, 4.1, 0.3, 0.3), [box(4.9, 4, 0.3, 0.3, { mirror: true })], { centreX: 10, tol: 0.2 });
  assert.equal(r.x, 15.1); // already within: 2*10-4.9 = 15.1
  assert.equal(r.y, 4);
  assert.ok(r.guides.some((g) => g.kind === 'mirror'));
});
test('nothing close: stays where the pointer is', () => {
  const r = smartSnap(box(3.33, 7.77), [box(10, 1)], { tol: 0.2 });
  assert.deepEqual([r.x, r.y, r.guides.length], [3.33, 7.77, 0]);
});
