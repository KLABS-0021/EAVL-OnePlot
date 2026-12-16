// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProject } from './project.js';
import { numbersOf, setNumber, duplicateOf, setTruss } from './transform.js';
import { tablesFromAuto, seatingFor, newTable, autoSeating } from './seating.js';

const LED = [{ id: 'p1', panelW: 1000, panelH: 500, pitch: 2.976 }, { id: 'p2', panelW: 500, panelH: 500, pitch: 2.976 }];
const base = () => {
  const p = createProject({ pax: 200 });
  p.items.push({ id: 'r', type: 'riser', x: 5, y: 10, w: 4, h: 2, rot: 0 });
  p.lx.trusses.push({ id: 't', name: 'US Truss', dir: 'h', len: 10, x: 10, y: 3 });
  p.lx.placed['g:0'] = { x: 12, y: 3, rot: 0, pos: 'US Truss' };
  p.led.walls.push({ id: 'w', name: 'LED', libId: 'p1', cols: 8, rows: 9, strips: [{ side: 'left', libId: 'p2' }], x: 15, y: 1, rot: 0, mount: 'ground' });
  p.led.screens.push({ id: 's', name: 'DSM', size: 65, x: 3, y: 3, rot: 0, mount: 'Stand' });
  return p;
};

test('building item: rotation snaps to 90°, size follows the footprint after turning', () => {
  let p = base();
  const t = { kind: 'item', id: 'r' };
  p = setNumber(p, t, 'rot', 80);
  assert.equal(p.items.find((i) => i.id === 'r').rot, 90);
  p = setNumber(p, t, 'w', 3); // footprint width of a turned riser = its depth
  assert.equal(p.items.find((i) => i.id === 'r').h, 3);
  assert.equal(numbersOf(p, t).w, 3);
  p = setNumber(p, t, 'elev', 0.6);
  assert.equal(numbersOf(p, t).elev, 0.6);
});

test('truss: length, trim, and turning keeps its lights on it', () => {
  let p = base();
  const t = { kind: 'truss', id: 't' };
  p = setNumber(p, t, 'elev', 7.5);
  assert.equal(p.lx.trusses[0].trim, 7.5);
  p = setNumber(p, t, 'rot', 90);
  assert.equal(p.lx.trusses[0].dir, 'v');
  assert.deepEqual([p.lx.placed['g:0'].x, p.lx.placed['g:0'].y], [10, 5]); // the light turned with the truss
  p = setNumber(p, t, 'x', 11);
  assert.equal(p.lx.placed['g:0'].x, 11);
});

test('LED wall: size snaps to whole panels and keeps the strips', () => {
  let p = base();
  const t = { kind: 'wall', id: 'w' };
  const n = numbersOf(p, t, { ledLib: LED });
  assert.equal(n.w, 8.5); // 0.5 m strip + 8 × 1 m
  p = setNumber(p, t, 'w', 10.3, { ledLib: LED });
  assert.equal(p.led.walls[0].cols, 10);
  p = setNumber(p, t, 'tall', 3.2, { ledLib: LED });
  assert.equal(p.led.walls[0].rows, 6);
  p = setNumber(p, t, 'elev', 1.5);
  assert.equal(numbersOf(p, t, { ledLib: LED }).elev, 1.5);
});

test('stage, screen and duplicate', () => {
  let p = base();
  p = setNumber(p, { kind: 'stage', id: 'stage' }, 'w', 14);
  assert.equal(p.venue.stage.w, 14);
  assert.equal(p.venue.stage.preset, 'custom');
  p = setNumber(p, { kind: 'stage', id: 'stage' }, 'elev', 1.2);
  assert.equal(numbersOf(p, { kind: 'stage', id: 'stage' }).elev, 1.2);
  p = setNumber(p, { kind: 'screen', id: 's' }, 'w', 1.9);
  assert.equal(p.led.screens[0].size, 86);
  const d = duplicateOf(p, { kind: 'wall', id: 'w' });
  assert.equal(d.project.led.walls.length, 2);
  assert.equal(d.target.kind, 'wall');
});

test('light dropped near a truss snaps on; above the room it is parked', () => {
  let p = base();
  const t = { kind: 'fixture', id: 'g:0' };
  p = setNumber(p, t, 'y', 8);
  assert.equal(p.lx.placed['g:0'].pos, 'Floor');
  p = setNumber(p, t, 'y', 3.3);
  assert.equal(p.lx.placed['g:0'].pos, 'US Truss');
  p = setNumber(p, t, 'rot', -30);
  assert.equal(p.lx.placed['g:0'].rot, 330);
  assert.equal(setTruss(p.lx, 'nope', {}), p.lx);
});

test('tables by hand: copied from the automatic layout, then Pax no longer moves them', () => {
  let p = base();
  const auto = autoSeating(p);
  p = { ...p, tables: tablesFromAuto(p) };
  let s = seatingFor(p);
  assert.equal(s.manual, true);
  assert.equal(s.units.length, auto.units.length);
  p = { ...p, info: { ...p.info, pax: 800 } };
  assert.equal(seatingFor(p).units.length, auto.units.length);
  const id = p.tables.list[0].id;
  p = setNumber(p, { kind: 'table', id }, 'w', 2.4);
  p = setNumber(p, { kind: 'table', id }, 'seats', 12);
  s = seatingFor(p);
  assert.equal(s.units[0].size, 2.4);
  assert.equal(s.placedSeats, (auto.units.length - 1) * 10 + 12);
  const t = newTable(p);
  assert.ok(!p.tables.list.some((u) => Math.hypot(u.x - t.x, u.y - t.y) < 2));
});
