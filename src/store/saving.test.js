import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSaver } from './autosave.js';
import { packDraft, unpackDraft } from './draft.js';
import { repairProject, goodPreset, goodGear } from './repair.js';
import { projectToFile, projectFromFile, gearFromFile } from './projectFile.js';
import { createProject } from '../model/project.js';
import { snapshotRig } from '../model/savedPresets.js';
import { keyAge } from './db.js';

test('a failed save says so, and the next try saves the newest version', async () => {
  let ok = false; const saved = [], states = [];
  const s = makeSaver({ delay: 1e6, retry: 1e6, onState: (x) => states.push(x.state), save: async (p, rev) => { if (!ok) throw new Error('no'); saved.push(p.n); return { rev: rev + 1 }; } });
  s.touch({ n: 1 }); assert.equal(await s.flush(), false); assert.equal(s.state(), 'error');
  s.touch({ n: 2 }); assert.ok(!states.includes('saved'));
  ok = true; assert.equal(await s.flush(), true); assert.deepEqual(saved, [2]); assert.equal(s.state(), 'saved'); s.stop();
});
test('edits made while saving are saved too, one save at a time', async () => {
  const saved = []; let live = 0;
  const s = makeSaver({ delay: 1e6, save: async (p, rev) => { live += 1; assert.equal(live, 1); await new Promise((r) => { setTimeout(r, 10); }); live -= 1; saved.push([p.n, rev]); return { rev: rev + 1 }; } });
  s.touch({ n: 1 }); const a = s.flush(); s.touch({ n: 2 }); const b = s.flush();
  assert.equal(await a, true); assert.equal(await b, true); assert.deepEqual(saved, [[1, 0], [2, 1]]); assert.equal(s.rev(), 2); s.stop();
});
test('another tab got there first: it stops, and only saves again when told to', async () => {
  let n = 0;
  const s = makeSaver({ delay: 1e6, save: async (p, rev, { force }) => { n += 1; if (!force) { const e = new Error('x'); e.name = 'SaveConflict'; e.kind = 'changed'; throw e; } return { rev: 9 }; } });
  s.touch({}); assert.equal(await s.flush(), false); assert.equal(s.state(), 'conflict');
  s.touch({}); assert.equal(await s.flush(), false); assert.equal(n, 1);
  assert.equal(await s.flush({ force: true }), true); assert.equal(s.rev(), 9); s.stop();
});
test('the last-seconds note puts pictures back', () => {
  const pic = 'data:' + 'x'.repeat(9000) + 'END', saved = { id: 'p', a: 1, led: { content: pic } };
  const t = packDraft({ id: 'p', a: 2, led: { content: pic } }, 3, 'tab'); assert.ok(t.length < 500);
  assert.deepEqual(unpackDraft(JSON.parse(t), saved), { id: 'p', a: 2, led: { content: pic } });
  assert.equal(unpackDraft(JSON.parse(t), { id: 'other' }), null);
});
test('damaged projects open with the good parts kept', () => {
  const p = createProject({ event: 'Gala', pax: 100 }), n = p.items.length;
  assert.equal(repairProject(p).dropped, 0);
  const r = repairProject({ ...p, items: [...p.items, null, { type: 'door', x: 'a', y: 1, w: 1, h: 1 }], lx: { groups: 'x', trusses: [null, { id: 't', name: 'T', x: 1, y: 1, len: 5 }], show: { state: null, looks: [null] } }, sound: null, led: { walls: {} }, util: 5, pixel: { strips: [{ points: null }] }, tables: { list: 'q' }, info: null });
  assert.ok(r.dropped >= 8); assert.equal(r.project.items.length, n); assert.equal(r.project.lx.trusses.length, 1); assert.equal(r.project.info.event, 'Untitled event');
  assert.equal(repairProject(null).project, null); assert.ok(repairProject({ id: 'x' }).project.venue.width > 0);
});
test('presets and gear are checked', () => {
  const p = createProject({});
  assert.ok(goodPreset(snapshotRig(p.lx, p.venue, { name: 'A' }))); assert.ok(!goodPreset({ name: 'A' })); assert.ok(!goodPreset(null));
  assert.ok(!goodGear('lx', { id: 'a', model: 'M', modes: [] })); assert.ok(goodGear('sound', { id: 'a', model: 'M' }));
});
test('a project file carries the custom gear it uses, and nothing else', () => {
  const p = createProject({ event: 'G' }); p.rev = 7;
  p.lx.groups = [{ id: 'g', lib: 'mine', qty: 2, prefix: 'X', fid: 1, u: 1, mode: 0 }];
  const mine = { id: 'mine', brand: 'B', model: 'M', type: 'PAR', modes: [{ name: 'a', ch: 4 }], lastUsed: 5 };
  const t = projectToFile(p, { lx: [mine, { ...mine, id: 'other' }], sound: [], led: [] });
  const g = gearFromFile(t); assert.deepEqual(g.lx.map((l) => l.id), ['mine']); assert.equal(g.lx[0].lastUsed, undefined);
  assert.equal(projectFromFile(t).rev, undefined); assert.equal(gearFromFile(projectToFile(p)), null);
  assert.throws(() => projectFromFile('{"app":"OnePlot","kind":"project","project":{"id":"x"}}'), /too damaged/);
});
test('age of a stored file from its name', () => {
  const k = `oneplot:video:${(Date.now() - 2 * 86400000).toString(36)}ab12`;
  assert.ok(keyAge(k) > 1.9 * 86400000); assert.ok(keyAge(k.replace('video:', 'music:song')) > 1.9 * 86400000); assert.equal(keyAge('oneplot:video:zz'), 0);
});
