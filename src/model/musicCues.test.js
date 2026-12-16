import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyse, autoLook, cueAt } from './musicCues.js';

// A made-up song: 128 BPM kick drum; quiet for 32 bars, loud for 32 bars, quiet again for 16
function song(bpm = 128, sr = 22050) {
  const beat = 60 / bpm, bars = [32, 32, 16], loud = [0.15, 1, 0.12];
  const dur = bars.reduce((a, b) => a + b, 0) * 4 * beat;
  const s = new Float32Array(Math.floor(dur * sr));
  let t0 = 0;
  bars.forEach((n, k) => {
    for (let b = 0; b < n * 4; b++) {
      const at = Math.floor((t0 + b * beat) * sr);
      for (let i = 0; i < sr * 0.12 && at + i < s.length; i++) s[at + i] += loud[k] * Math.sin(2 * Math.PI * 60 * (i / sr)) * Math.exp(-i / (sr * 0.04));
    }
    // a bit of steady "pad" so it is not silent between hits
    for (let i = Math.floor(t0 * sr); i < Math.floor((t0 + n * 4 * beat) * sr); i++) s[i] += loud[k] * 0.05 * Math.sin(2 * Math.PI * 440 * (i / sr));
    t0 += n * 4 * beat;
  });
  return { s, sr, dur };
}

test('finds the tempo, the parts and makes cues', () => {
  const { s, sr } = song();
  const r = analyse(s, sr);
  assert.ok(Math.abs(r.bpm - 128) < 2, `bpm ${r.bpm}`);
  const kinds = r.sections.map((x) => x.kind);
  assert.ok(kinds.includes('drop'), kinds.join(','));
  const drop = r.sections.find((x) => x.kind === 'drop');
  assert.ok(Math.abs(drop.t0 - 60) < 6, `drop starts at ${drop.t0}`); // 32 bars at 128 BPM = 60 s
  assert.equal(r.cues[0].t, 0);
  assert.ok(r.cues.length >= 3);
  assert.equal(cueAt(r.cues, 61) >= 1, true);
});

test('auto looks colour every light; only moving heads move', () => {
  const fx = [{ key: 'a:0', type: 'Moving Head Hybrid', placed: { x: 1, y: 1 } }, { key: 'b:0', type: 'PAR', placed: { x: 2, y: 1 } }];
  const l = autoLook('drop', 0, fx, { 'a:0': { ax: 5, ay: 6 } });
  assert.ok(l.state['a:0'].move && l.state['a:0'].ax === 5);
  assert.equal(l.state['b:0'].move, undefined);
  assert.equal(l.state['b:0'].intensity, 100);
});
