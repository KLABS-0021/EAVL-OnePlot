import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tidyRev, nextRev, revText, monthGrid, dateText } from './info.js';

test('revision is written as V1.0, V1.1', () => {
  assert.equal(tidyRev('1'), 'V1.0'); assert.equal(tidyRev(' v1.2 '), 'V1.2'); assert.equal(tidyRev('A'), 'A');
  assert.equal(nextRev('V1.0'), 'V1.1'); assert.equal(nextRev('V1.9'), 'V1.10'); assert.equal(nextRev('A'), 'V1.0');
  assert.equal(revText('V1.1'), 'V1.1'); assert.equal(revText('A'), 'Rev A');
});
test('calendar month, Monday first', () => {
  const g = monthGrid(2027, 1); // Feb 2027 starts on a Monday
  assert.equal(g[0].iso, '2027-02-01'); assert.equal(g[28].out, true); assert.equal(dateText('2027-02-20'), 'Sat 20 Feb 2027');
});
