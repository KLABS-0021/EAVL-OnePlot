import test from 'node:test';
import assert from 'node:assert/strict';
import { stripLength, pixelCount, stripSamples, pixelColor, stripAroundBox, stripAlongLine, lookColours } from './pixel.js';

test('length and pixel count of a strip along the stage front', () => {
  const s = stripAlongLine('p1', 'Stage nose', { x: 0, y: 6 }, { x: 12, y: 6 }, 1);
  assert.equal(stripLength(s), 12);
  assert.equal(pixelCount(s), 720);
  const pts = stripSamples(s, 100);
  assert.equal(pts.length, 100);
  assert.ok(Math.abs(pts[0].x - 0.06) < 1e-9 && pts[99].u < 1);
});
test('a strip round a podium is closed', () => {
  const s = stripAroundBox('p2', 'Podium', { x: 0, y: 0, w: 0.7, h: 0.5 }, 1.1);
  assert.equal(stripLength(s), 2.4);
});
test('effects give colours in range and move with time', () => {
  const s = { ...stripAlongLine('p', 'x', { x: 0, y: 0 }, { x: 1, y: 0 }, 0), effect: 'rainbow' };
  const a = pixelColor(s, 0.2, 0), b = pixelColor(s, 0.2, 2);
  assert.ok(a.every((v) => v >= 0 && v <= 1));
  assert.notDeepEqual(a, b);
  assert.deepEqual(pixelColor({ ...s, effect: 'solid', colors: ['#FF0000'] }, 0.5, 3), [1, 0, 0]);
});
test('following looks uses the look colours', () => {
  const look = { state: { a: { color: '#00FF00' }, b: { color: '#00FF00' }, c: { color: '#0000FF' } } };
  assert.deepEqual(lookColours(look), ['#00FF00', '#0000FF']);
  const s = { ...stripAlongLine('p', 'x', { x: 0, y: 0 }, { x: 1, y: 0 }, 0), effect: 'solid', follow: 'looks' };
  assert.deepEqual(pixelColor(s, 0.5, 0, { colors: lookColours(look) }), [0, 1, 0]);
});

test('a strip can climb: each corner has its own height', () => {
  const s = { ...stripAlongLine('p', 'up the wall', { x: 0, y: 0 }, { x: 0, y: 0 }, 0), points: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 3 }] };
  assert.equal(stripLength(s), 3);
  const pts = stripSamples(s, 10);
  assert.ok(pts[0].z < 0.3 && pts[9].z > 2.7);
});
