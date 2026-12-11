import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beamOf, spotRadius, moveAim, DEFAULT_WIDTH } from './showlight.js';

const f = { key: 'g:0', type: 'Moving Head Wash', placed: { x: 10, y: 2 } };

test('beam defaults: white, 100%, width by type, aims 5 m downstage of the light', () => {
  const b = beamOf(f, {}, { length: 20 });
  assert.deepEqual([b.color, b.intensity, b.width, b.gobo, b.ax, b.ay], ['#FFFFFF', 100, DEFAULT_WIDTH['Moving Head Wash'], 'open', 10, 7]);
  const s = beamOf(f, { 'g:0': { color: '#FF2020', intensity: 40, width: 12, gobo: 'dots', ax: 3, ay: 4 } }, { length: 20 });
  assert.deepEqual([s.color, s.intensity, s.width, s.gobo, s.ax, s.ay], ['#FF2020', 40, 12, 'dots', 3, 4]);
  // a light parked above the room still aims into the room
  assert.ok(beamOf({ ...f, placed: { x: 1, y: -3 } }, {}, { length: 20 }).ay > 0);
});

test('spot gets bigger with a wider beam and a longer throw', () => {
  const narrow = spotRadius(0, 0, 0, 0, 4), wide = spotRadius(0, 0, 0, 0, 40), far = spotRadius(0, 0, 10, 0, 40);
  assert.ok(narrow < wide && wide < far);
  assert.ok(Math.abs(wide - 6 * Math.tan((20 * Math.PI) / 180)) < 1e-9);
});

test('movements: still stays, sweep only moves left-right, circle keeps its radius, fan scales from the centre', () => {
  const base = { x: 5, y: 5 }, c = { x: 0, y: 5 };
  assert.deepEqual(moveAim({ type: 'none' }, 3, 0, 4, base, c), base);
  const sw = moveAim({ type: 'sweep', size: 2, speed: 1 }, 1, 0, 4, base, c);
  assert.equal(sw.y, 5); assert.ok(Math.abs(sw.x - 5) <= 2);
  const ci = moveAim({ type: 'circle', size: 2, speed: 1 }, 0.7, 0, 4, base, c);
  assert.ok(Math.abs(Math.hypot(ci.x - 5, ci.y - 5) - 2) < 1e-9);
  const fan = moveAim({ type: 'fan', size: 2, speed: 1 }, Math.PI / 2 / 1.2, 0, 4, base, c);
  assert.ok(Math.abs(fan.x - 8.75) < 1e-9);
  const b1 = moveAim({ type: 'ballyhoo', size: 2, speed: 1 }, 1, 0, 4, base, c), b2 = moveAim({ type: 'ballyhoo', size: 2, speed: 1 }, 1, 1, 4, base, c);
  assert.notDeepEqual(b1, b2);
});

test('real optics: bar cells aim the same way, strip is one wash, prism splits, bee-eye 19, hang height', async () => {
  const { beamShapes, hangHeight, isLit, opticsOf } = await import('./showlight.js');
  const bar = { key: 'd:0', type: 'LED Bar', lib: { type: 'LED Bar', optics: { style: 'cells', cells: 12, zoom: [4, 50], length: 1, tiltOnly: true } }, placed: { x: 10, y: 2, rot: 0, pos: 'Floor' } };
  // aim off to the side: a tilt-only bar still shoots straight out (y direction)
  const s = beamShapes({ fx: 10, fy: 2, mx: 14, my: 7, width: 10 }, bar, 0, 0.4).shapes;
  const spots = s.filter((x) => x.kind === 'spot');
  assert.equal(spots.length, 12);
  assert.ok(spots.every((p) => Math.abs(p.y - 7) < 1e-9));
  assert.ok(Math.abs(spots[0].x - (10 - 0.5 + 1 / 24)) < 1e-9);
  const strip = beamShapes({ fx: 10, fy: 2, mx: 10, my: 6, width: 120 }, { ...bar, lib: { type: 'LED Bar', optics: { style: 'strip', zoom: [120, 120], length: 1 } } }, 0, 3).shapes;
  assert.equal(strip.length, 1); assert.equal(strip[0].kind, 'strip');
  const hyb = { type: 'Moving Head Hybrid', lib: { type: 'Moving Head Hybrid' }, placed: { x: 0, y: 0 } };
  assert.equal(beamShapes({ fx: 0, fy: 0, mx: 0, my: 5, width: 10, prism: 8 }, hyb).shapes.filter((x) => x.kind === 'spot').length, 8);
  assert.equal(beamShapes({ fx: 0, fy: 0, mx: 0, my: 5, width: 10, prism: 3 }, hyb).shapes.filter((x) => x.kind === 'spot').length, 3);
  assert.equal(beamShapes({ fx: 0, fy: 0, mx: 0, my: 5, width: 10, prism: 0, mode: 'wash' }, hyb).mode, 'wash');
  const bee = { type: 'Moving Head Wash', lib: { type: 'Moving Head Wash', optics: { style: 'beeye', zoom: [4, 60] } }, placed: { x: 0, y: 0 } };
  assert.equal(beamShapes({ fx: 0, fy: 0, mx: 0, my: 5, width: 6 }, bee).shapes.filter((x) => x.kind === 'spot').length, 19);
  assert.equal(beamShapes({ fx: 0, fy: 0, mx: 0, my: 5, width: 40 }, bee).shapes.filter((x) => x.kind === 'spot').length, 1);
  // a Beam 230 can't zoom past 4°
  assert.equal(beamShapes({ fx: 0, fy: 0, mx: 0, my: 5, width: 30 }, { type: 'Moving Head Beam', lib: { type: 'Moving Head Beam' } }).width, 4);
  assert.deepEqual(opticsOf({ type: 'Moving Head Beam' }).prisms, [8]);
  const trusses = [{ name: 'US Truss', trim: 7.5 }];
  assert.equal(hangHeight({ placed: { pos: 'US Truss' } }, trusses), 7.5);
  assert.equal(hangHeight({ placed: { pos: 'Floor' } }, trusses), 0.4);
  assert.equal(isLit({ placed: { pos: 'Parking', y: -2.2 } }), false);
  assert.equal(isLit({ placed: { pos: 'Floor', y: 3 } }), true);
});
