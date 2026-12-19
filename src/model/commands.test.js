import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand } from './commands.js';

const trusses = [{ id: 'a', name: 'Back truss', x: 5, y: 1, len: 10 }, { id: 'b', name: 'Mid truss', x: 5, y: 4, len: 10 }, { id: 'c', name: 'Truss 3', x: 5, y: 7, len: 10 }];
const library = [{ id: 'jb', type: 'Moving Head Beam', brand: 'JUN', model: 'Pro Beam 230' }, { id: 'w1', type: 'Moving Head Wash', brand: 'X', model: 'Bee Eye 19' }];

test('add 6 beams on front truss', () => {
  const r = parseCommand('add 6 beams on front truss', { trusses, library });
  assert.equal(r.kind, 'lights'); assert.equal(r.n, 6); assert.equal(r.lib.id, 'jb'); assert.equal(r.truss.id, 'c'); assert.deepEqual(r.guessed, []);
});
test('incomplete: beam on truss → 4 beams on the front truss, guessed', () => {
  const r = parseCommand('beam on truss', { trusses, library });
  assert.equal(r.n, 4); assert.equal(r.truss.id, 'c');
  assert.deepEqual(r.guessed, ['4 lights', 'the Truss 3']);
  assert.match(r.label, /Add 4 beams spread on Truss 3/);
});
test('named truss and number words', () => {
  const r = parseCommand('eight wash on mid truss', { trusses, library });
  assert.equal(r.n, 8); assert.equal(r.truss.id, 'b'); assert.equal(r.lib.id, 'w1');
});
test('floor, and a type not in the library', () => {
  const r = parseCommand('4 par on floor', { trusses, library });
  assert.equal(r.floor, true); assert.equal(r.lib, null); assert.match(r.label, /no PAR in your fixture library/);
});
test('house lights', () => {
  assert.equal(parseCommand('house 45', {}).level, 50);
  assert.equal(parseCommand('house lights off', {}).level, 0);
});
test('not a command', () => {
  assert.equal(parseCommand('dmx patch', { trusses, library }), null);
});
