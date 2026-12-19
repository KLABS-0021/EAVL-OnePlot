import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalog, searchCatalog } from './catalog.js';

const cat = buildCatalog({ fixtures: [{ id: 'jb', brand: 'JUN', model: 'Pro Beam 230 7R', type: 'Moving Head Beam' }], speakers: [{ id: 'k2', brand: 'L-Acoustics', model: 'K2', type: 'Line array' }], panels: [{ id: 'p1', brand: 'Absen', model: 'PL2.9', pitch: 2.9 }] });
const first = (q) => (searchCatalog(cat, q)[0] || {}).label;

test('finds things by name, brand and kind', () => {
  assert.match(first('beam'), /Pro Beam 230/);
  assert.match(first('avolites'), /Lighting desk/);
  assert.match(first('generator'), /Generator/);
  assert.match(first('hoist'), /Chain motor/);
  assert.match(first('led wall'), /LED wall/);
});
test('small typos still find it', () => {
  assert.ok(searchCatalog(cat, 'chiar').some((e) => /chair/i.test(e.label)));
  assert.ok(searchCatalog(cat, 'genrator').some((e) => /Generator/.test(e.label)));
});
test('every entry knows how to be placed', () => {
  assert.ok(cat.length > 40);
  assert.ok(cat.every((e) => e.placing && e.placing.type && e.cat));
});
