// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProject } from '../model/project.js';
import { projectToFile, projectFromFile } from './projectFile.js';

test('a project file opens as a new copy with the same layout', () => {
  const p = createProject({ event: 'Gala', pax: 300 });
  p.venue.width = 82.8;
  const back = projectFromFile(projectToFile(p));
  assert.notEqual(back.id, p.id);
  assert.equal(back.venue.width, 82.8);
  assert.equal(back.info.event, 'Gala');
  assert.ok(Array.isArray(back.lx.trusses));
});

test('other files are refused with a clear message', () => {
  assert.throws(() => projectFromFile('hello'), /not a OnePlot project file/);
  assert.throws(() => projectFromFile('{"app":"Other"}'), /not a OnePlot project file/);
});
