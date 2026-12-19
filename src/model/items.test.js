import test from 'node:test';
import assert from 'node:assert/strict';
import { snapSteps } from './items.js';

const venue = { width: 20, length: 30, stage: { w: 10, d: 5, shape: 'rect' } }; // stage x 5..15, y 0..5
const steps = { w: 1.2, h: 0.9 };

test('steps snap to the stage front and slide along it', () => {
  const r = snapSteps(venue, steps, 8, 7);
  assert.deepEqual(r, { x: 8, y: 5.45, rot: 0 });
  const far = snapSteps(venue, steps, 30, 6.5); // past the corner: stays on the stage edge
  assert.equal(far.x <= 15 - 0.6 || far.rot === 270, true);
});
test('steps on the left side climb to the right', () => {
  const r = snapSteps(venue, steps, 3, 2);
  assert.deepEqual(r, { x: 4.55, y: 2, rot: 90 });
});
test('no stage: no snap', () => {
  assert.equal(snapSteps({ width: 10, length: 10, stage: null }, steps, 1, 1), null);
});

import { pushOut } from './items.js';
test('a podium dropped into a DJ booth slides out beside it', () => {
  const booth = { id: 'a', type: 'flowers', x: 5, y: 5, w: 0.6, h: 0.6 };
  const pod = { id: 'b', type: 'rostrum', x: 5.2, y: 5, w: 0.7, h: 0.5 };
  const r = pushOut(pod, [booth, pod]);
  assert.ok(r && r.x >= 5 + 0.3 + 0.35);
});
test('things on a table are not pushed off it', () => {
  const table = { id: 'a', type: 'ibm', x: 5, y: 5, w: 1.8, h: 0.45 };
  const pod = { id: 'b', type: 'rostrum', x: 5, y: 5, w: 0.7, h: 0.5 };
  assert.equal(pushOut(pod, [table, pod]), null);
});
