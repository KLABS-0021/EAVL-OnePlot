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

test('building item: turns to any angle; width / depth are its own', () => {
  let p = base();
  const t = { kind: 'item', id: 'r' };
  p = setNumber(p, t, 'rot', 37);
  assert.equal(p.items.find((i) => i.id === 'r').rot, 37);
  p = setNumber(p, t, 'rot', -10);
  assert.equal(p.items.find((i) => i.id === 'r').rot, 350);
  p = setNumber(p, t, 'w', 3);
  assert.equal(p.items.find((i) => i.id === 'r').w, 3);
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

test('stage turns to any angle; steps and drape turn with it; points on the turned stage', async () => {
  const { createProject, stageParts, inStagePart, stageRect } = await import('./project.js');
  let p = createProject();
  const st = stageRect(p.venue);
  const steps0 = p.items.filter((i) => i.type === 'steps').map((i) => [i.x, i.y]);
  p = setNumber(p, { kind: 'stage', id: 'stage' }, 'rot', 90);
  assert.equal(p.venue.stage.rot, 90);
  assert.equal(numbersOf(p, { kind: 'stage', id: 'stage' }).rot, 90);
  const steps1 = p.items.filter((i) => i.type === 'steps').map((i) => [i.x, i.y]);
  assert.notDeepEqual(steps0, steps1);
  const parts = stageParts(p.venue);
  // 12 x 6 stage turned 90°: now 6 wide and 12 deep around the same centre
  assert.ok(parts.some((q) => inStagePart(q, st.cx, st.cy + 5.5)));
  assert.ok(!parts.some((q) => inStagePart(q, st.cx + 5.5, st.cy)));
});

test('items: footprint and hit test at any angle', async () => {
  const { itemBox, inItem } = await import('./items.js');
  const it = { type: 'riser', x: 10, y: 10, w: 4, h: 2, rot: 45 };
  const b = itemBox(it);
  assert.ok(Math.abs(b.w - 4.24) < 0.02 && Math.abs(b.h - 4.24) < 0.02);
  assert.ok(inItem(it, 11, 11)); assert.ok(!inItem(it, 11.9, 8.1));
});
