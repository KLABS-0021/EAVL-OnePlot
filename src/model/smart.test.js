import { test } from 'node:test';
import assert from 'node:assert/strict';
import { smartLight, smartAim, smartSpeaker, smartSound, smartWall, smartTv, smartItem, smartUtil, snapToWall, stageZone } from './smart.js';
import { ITEM_TYPES, itemType } from './items.js';

// 30 × 20 m room, 12 × 6 m stage centred on the top wall (x 9–21, front at y = 6)
const venue = { shape: 'rect', width: 30, length: 20, stage: { w: 12, d: 6, shape: 'rect' } };
const trusses = [{ id: 'a', name: 'US Truss', x: 10, y: 2, len: 10, angle: 0, trim: 6 }, { id: 'b', name: 'Front Truss', x: 9, y: 11, len: 12, angle: 0, trim: 6 }];
const mk = (type, x, y, o = {}) => { const T = itemType(type); return { id: type + x + y, type, x, y, w: T.w, h: T.h, rot: 0, ...o }; };
const L = (type, x, y, pos) => ({ key: 'k', type, placed: { x, y, pos } });
const V = (rot) => { const a = (rot * Math.PI) / 180; return [Math.round(Math.sin(a) * 100) / 100, Math.round(Math.cos(a) * 100) / 100]; }; // where a speaker looks

test('stage zones', () => {
  assert.equal(stageZone(venue, 15, 3).zone, 'stage'); assert.equal(stageZone(venue, 15, 7).zone, 'lip');
  assert.equal(stageZone(venue, 4, 3).zone, 'wing'); assert.equal(stageZone(venue, 15, 14).zone, 'room');
});
test('lights hang on the nearest truss, one per clamp; bars follow the truss; floor lights stay down', () => {
  const a = smartLight('Moving Head Beam', 12, 2.9, { venue, trusses });
  assert.deepEqual([a.pos, a.y], ['US Truss', 2]);
  const b = smartLight('Moving Head Beam', 12, 2.2, { venue, trusses, placed: { q: { x: 12, y: 2, pos: 'US Truss' } } });
  assert.ok(Math.abs(b.x - 12) >= 0.4 && b.y === 2);
  assert.equal(smartLight('LED Bar', 4, 5, { venue, trusses: [{ name: 'Boom', x: 4, y: 3, len: 4, angle: 90 }] }).rot, 90);
  assert.equal(smartLight('PAR', 15, 5, { venue, trusses }).pos, 'Floor');
  assert.equal(smartLight('Haze / Smoke / Effect', 12, 2, { venue, trusses }).pos, 'Floor');
});
test('lights point where they would on a show', () => {
  const front = smartAim(L('Moving Head Profile', 12, 11, 'Front Truss'), venue); assert.ok(front.ay < 6 && front.az === undefined);
  const back = smartAim(L('Moving Head Beam', 18, 2, 'US Truss'), venue); assert.ok(back.ay > 6 && back.ax > 18);
  const wash = smartAim(L('Moving Head Wash', 12, 2, 'US Truss'), venue); assert.ok(wash.ay < 6);
  const l = smartAim(L('Moving Head Beam', 11, 1, 'Floor'), venue), r = smartAim(L('Moving Head Beam', 19, 1, 'Floor'), venue);
  assert.ok(l.az > 5 && r.az > 5 && l.ax < 11 && r.ax > 19); // floor beams fan up and out
  const up = smartAim(L('PAR', 0.2, 12, 'Floor'), venue); assert.ok(up.ax < 0.5 && up.az > 1); // uplighter
  assert.ok(smartAim(L('Blinder', 15, 2, 'US Truss'), venue).ay > 10);
});
test('speakers', () => {
  const typeOf = (s) => s.t;
  assert.deepEqual(V(smartSpeaker('Line array', 7, 6, { venue }).rot), [0, 1]); assert.equal(smartSpeaker('Line array', 7, 6, { venue }).mount, 'flown');
  const sub = smartSpeaker('Subwoofer', 12, 5.5, { venue }); assert.ok(sub.y > 6.3);
  const top = smartSpeaker('Point source top', 7.3, 7.2, { venue, sound: [{ kind: 'speaker', t: 'Subwoofer', x: 7, y: 7 }], typeOf });
  assert.deepEqual([top.x, top.y, top.mount], [7, 7, 'sub']); assert.ok(V(top.rot)[0] > 0); // turned in to the audience
  const w = smartSpeaker('Wedge monitor', 15, 6.5, { venue, items: [mk('singerF', 15, 4)] });
  assert.ok(w.y < 6); assert.deepEqual(V(w.rot), [0, -1].map((n) => n + 0));
  const df = smartSpeaker('Drum fill', 17, 2, { venue, items: [mk('drumkit', 15, 2)] }); assert.deepEqual(V(df.rot)[0], -1);
  const m = smartSound('mic', 15.3, 4.5, { venue, items: [mk('singerF', 15, 4)] }); assert.deepEqual([m.x, m.y], [15, 4.4]);
});
test('LED walls size to the stage; TVs know if they are for the performers or the audience', () => {
  const w = smartWall({ panelW: 1000, panelH: 500 }, 15.8, 1.5, { venue, ceiling: 6, stageH: 1 });
  assert.equal(w.x, 15); assert.equal(w.cols, 7); assert.equal(w.rows, 8); assert.equal(w.rot, 0);
  assert.equal(smartTv(15, 6.6, { venue }).use, 'DSM'); assert.equal(smartTv(15, 6.6, { venue }).rot, 180);
  const wall = smartTv(29.7, 12, { venue }); assert.equal(wall.mount, 'Wall'); assert.equal(wall.rot, 90);
  assert.equal(smartTv(8, 12, { venue }).rot, 0);
});
test('furniture, people and backline', () => {
  const S = (type, x, y, items = [], o = {}) => smartItem(mk(type, x, y, o), x, y, { venue, items });
  assert.equal(S('rostrum', 11, 4).rot, 0);
  const p = S('presenterM', 11.3, 3.9, [mk('rostrum', 11, 4)]); assert.ok(p.x === 11 && p.y < 4 && p.rot === 0);
  assert.deepEqual([S('drumkit', 15.5, 2.5, [mk('drumriser', 15, 2)]).x], [15]);
  const c = S('chairbanquet', 15, 14.8, [mk('roundtable', 15, 13)]); assert.equal(c.rot, 180); assert.ok(Math.abs(c.y - 14.1) < 0.02);
  const c2 = S('chairplain', 15, 12.2, [mk('oblong', 15, 13)]); assert.equal(c2.rot, 0);
  const bar = S('bar', 28.8, 12); assert.equal(bar.rot, 90); assert.ok(bar.x < 29);
  const door = mk('door', 15, 20, { rot: 0 }); const carpet = S('carpet', 15, 16, [door]); assert.ok(carpet.y < 15.1 && carpet.x === 15);
  assert.equal(S('registration', 15, 10, [door]).rot, 0);
});
test('every item gives sane numbers anywhere in the room', () => {
  for (const T of ITEM_TYPES) for (const [x, y] of [[15, 3], [15, 6.5], [0.4, 10], [15, 15], [29, 19], [4, 2]]) {
    const r = smartItem(mk(T.id, x, y), x, y, { venue, items: [mk('oblong', 14, 14), mk('door', 15, 20), mk('rostrum', 12, 4)] });
    assert.ok(Number.isFinite(r.x) && Number.isFinite(r.y), T.id); assert.ok(r.rot === undefined || (r.rot >= 0 && r.rot < 360), T.id + r.rot);
    assert.ok(Math.hypot(r.x - x, r.y - y) < 8, T.id);
  }
});
test('utilities: hoists over the truss, distro on the wall; no stage does not break anything', () => {
  assert.deepEqual([smartUtil('motor', 12, 2.8, { venue, trusses }).y], [2]);
  assert.ok(smartUtil('db', 1, 10, { venue }).x < 0.4);
  const bare = { shape: 'rect', width: 20, length: 15, stage: null };
  assert.ok(smartItem(mk('camera', 5, 5), 5, 5, { venue: bare }).x === 5); smartTv(5, 5, { venue: bare }); smartWall({}, 5, 5, { venue: bare }); smartSpeaker('Wedge monitor', 5, 5, { venue: bare }); smartAim(L('PAR', 5, 5, 'x'), bare);
  assert.equal(snapToWall(bare, 10, 7, 0.5, 1), null);
});
