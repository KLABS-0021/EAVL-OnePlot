// Music → light show cues, worked out in the browser (no internet, no cost).
// 1. Loudness, moment by moment (10 ms steps) → the "hits" (sudden rises).
// 2. Tempo (BPM) from how often the hits repeat, and where the first beat lands.
// 3. Energy per bar (4 beats) → song parts: intro / calm / build / drop / outro.
// 4. A cue at the start of each part (and every 8 bars in long parts), each with a ready look.

export const MAX_SONG_SEC = 180; // 3 minutes per show
export const CUE_KINDS = {
  intro: { label: 'Intro', color: '#5B6B8C' },
  calm: { label: 'Calm', color: '#2D5BFF' },
  build: { label: 'Build-up', color: '#F79009' },
  drop: { label: 'Drop', color: '#E31B54' },
  outro: { label: 'Outro', color: '#7A5AF8' },
};

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };

/** Loudness envelope: one value per 10 ms (RMS, plus a bass-only one for the kick drum). */
export function envelope(samples, sampleRate) {
  const hop = Math.max(1, Math.round(sampleRate * 0.01));
  const n = Math.floor(samples.length / hop);
  const full = new Float32Array(n), low = new Float32Array(n);
  const k = 1 - Math.exp((-2 * Math.PI * 150) / sampleRate); // one-pole low-pass at ~150 Hz
  let lp = 0;
  for (let i = 0; i < n; i++) {
    let a = 0, b = 0;
    for (let j = i * hop, e = j + hop; j < e; j++) { const v = samples[j]; lp += k * (v - lp); a += v * v; b += lp * lp; }
    full[i] = Math.sqrt(a / hop); low[i] = Math.sqrt(b / hop);
  }
  return { full, low, hop: hop / sampleRate };
}

/** Onset strength: how sharply the (compressed) loudness rises at each step. */
export function onsets(env) {
  const { full, low } = env, n = full.length, o = new Float32Array(n);
  for (let i = 1; i < n; i++) {
    const a = Math.log1p(100 * full[i]) - Math.log1p(100 * full[i - 1]);
    const b = Math.log1p(300 * low[i]) - Math.log1p(300 * low[i - 1]);
    o[i] = Math.max(0, a) + 1.5 * Math.max(0, b);
  }
  return o;
}

/** Tempo (BPM, 80–180) and the time of the first beat (s). */
export function tempo(o, step) {
  const n = o.length;
  if (n < 400) return { bpm: 120, beat0: 0 };
  let mean = 0; for (let i = 0; i < n; i++) mean += o[i]; mean /= n;
  const c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = o[i] - mean;
  let best = { bpm: 120, score: -Infinity };
  for (let bpm = 70; bpm <= 190; bpm += 0.5) {
    const lag = 60 / bpm / step;
    // autocorrelation at 1 and 2 beats (fractional lag by rounding), weighted towards 120 BPM
    let sc = 0;
    for (const m of [1, 2, 4]) {
      const L = Math.round(lag * m);
      let s = 0; for (let i = L; i < n; i++) s += c[i] * c[i - L];
      sc += s / (n - L) / m;
    }
    const w = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
    if (sc * w > best.score) best = { bpm, score: sc * w };
  }
  let bpm = best.bpm;
  while (bpm < 85) bpm *= 2;
  while (bpm > 175) bpm /= 2;
  const period = 60 / bpm / step;
  let phase = 0, top = -1;
  for (let p = 0; p < period; p++) {
    let s = 0; for (let t = p; t < n; t += period) s += o[Math.round(t)] || 0;
    if (s > top) { top = s; phase = p; }
  }
  return { bpm: Math.round(bpm * 10) / 10, beat0: phase * step };
}

/** Full analysis of one song window. Times are seconds from the start of the window. */
export function analyse(samples, sampleRate) {
  const env = envelope(samples, sampleRate);
  const o = onsets(env);
  const { bpm, beat0 } = tempo(o, env.hop);
  const dur = samples.length / sampleRate;
  const beat = 60 / bpm, bar = beat * 4;
  // energy per bar
  const bars = [];
  for (let t = beat0; t + bar * 0.5 < dur; t += bar) {
    const a = Math.floor(t / env.hop), b = Math.min(env.full.length, Math.floor((t + bar) / env.hop));
    let s = 0; for (let i = a; i < b; i++) s += env.full[i];
    bars.push({ t: Math.round(t * 1000) / 1000, raw: b > a ? s / (b - a) : 0 });
  }
  if (!bars.length) bars.push({ t: 0, raw: 0 });
  const lo = pct(bars.map((x) => x.raw), 0.1), hi = pct(bars.map((x) => x.raw), 0.95);
  bars.forEach((x) => { x.e = hi > lo ? Math.max(0, Math.min(1, (x.raw - lo) / (hi - lo))) : 0.5; });
  // smooth (3-bar median) and give each bar a kind
  const sm = bars.map((_, i) => median(bars.slice(Math.max(0, i - 1), i + 2).map((x) => x.e)));
  const kinds = sm.map((e) => (e < 0.38 ? 'calm' : e < 0.72 ? 'build' : 'drop'));
  // rising into a drop = build-up (the 2–4 bars before it)
  for (let i = 1; i < kinds.length; i++) if (kinds[i] === 'drop' && kinds[i - 1] === 'calm') { for (let j = Math.max(0, i - 2); j < i; j++) kinds[j] = 'build'; }
  // parts: runs of the same kind, at least 2 bars long
  let parts = [];
  kinds.forEach((k, i) => { const last = parts[parts.length - 1]; if (last && last.kind === k) last.n += 1; else parts.push({ kind: k, i0: i, n: 1 }); });
  for (let changed = true; changed;) {
    changed = false;
    for (let i = 0; i < parts.length; i++) {
      if (parts[i].n >= 2 || parts.length === 1) continue;
      const into = i > 0 ? i - 1 : i + 1;
      parts[into].n += parts[i].n; if (into > i) parts[into].i0 = parts[i].i0;
      parts.splice(i, 1); changed = true; break;
    }
    // join neighbours that became the same
    for (let i = 1; i < parts.length; i++) if (parts[i].kind === parts[i - 1].kind) { parts[i - 1].n += parts[i].n; parts.splice(i, 1); changed = true; break; }
  }
  // a drop straight after a quiet part: the last 4 bars of the quiet part become the build-up
  for (let i = 1; i < parts.length; i++) {
    if (parts[i].kind === 'drop' && parts[i - 1].kind === 'calm' && parts[i - 1].n >= 8) {
      parts[i - 1].n -= 4;
      parts.splice(i, 0, { kind: 'build', i0: parts[i].i0 - 4, n: 4 });
      i += 1;
    }
  }
  if (parts.length && parts[0].kind === 'calm') parts[0].kind = 'intro';
  if (parts.length > 1 && parts[parts.length - 1].kind !== 'drop') parts[parts.length - 1].kind = 'outro';
  const sections = parts.map((p) => ({ kind: p.kind, t0: bars[p.i0].t, t1: p.i0 + p.n < bars.length ? bars[p.i0 + p.n].t : dur, bars: p.n }));
  sections[0].t0 = 0;
  // cues: each part, plus every 8 bars inside long parts (a new variation of the same look)
  const cues = [];
  const count = {};
  sections.forEach((sec) => {
    for (let b = 0; b < sec.bars; b += 8) {
      if (b > 0 && sec.bars - b < 4) break;
      const v = (count[sec.kind] = (count[sec.kind] || 0) + 1) - 1;
      cues.push({ id: `c${cues.length + 1}`, t: Math.round((sec.t0 + b * bar) * 100) / 100, kind: sec.kind, v, look: 'auto' });
    }
  });
  cues[0].t = 0;
  return { bpm, beat0: Math.round(beat0 * 1000) / 1000, bar: Math.round(bar * 1000) / 1000, dur: Math.round(dur * 100) / 100, bars: bars.map((x) => ({ t: x.t, e: Math.round(x.e * 100) / 100 })), sections, cues };
}

// ---------- ready looks for each kind of song part, built for the lights in the plot ----------
const PALETTES = {
  intro: [['#2D5BFF', '#5B2DFF'], ['#1FE3FF', '#2D5BFF']],
  calm: [['#2D5BFF', '#FFD8A0'], ['#5B2DFF', '#1FE3FF'], ['#FF9A1F', '#FFD8A0']],
  build: [['#FF9A1F', '#FF2020'], ['#FFE433', '#5B2DFF'], ['#1FE3FF', '#FF2DB4']],
  drop: [['#FF2020', '#FFFFFF'], ['#1FE3FF', '#FF2DB4'], ['#5B2DFF', '#FFE433'], ['#21E05A', '#2D5BFF'], ['#FFFFFF', '#FF2DB4']],
  outro: [['#FFD8A0', '#5B2DFF'], ['#FF9A1F', '#2D5BFF']],
};
const MOVE = {
  intro: { type: 'sweep', speed: 0.35, size: 2 },
  calm: { type: 'sweep', speed: 0.45, size: 2.5 },
  build: { type: 'fan', speed: 0.9, size: 3 },
  drop: [{ type: 'ballyhoo', speed: 1.6, size: 4 }, { type: 'circle', speed: 1.4, size: 3.5 }, { type: 'fan', speed: 1.8, size: 4 }],
  outro: { type: 'none', speed: 1, size: 3 },
};
const DIM = { intro: 45, calm: 65, build: 85, drop: 100, outro: 35 };
const isMover = (f) => /moving|hybrid|beam|spot|wash/i.test((f.type || (f.lib && f.lib.type) || ''));

/** A ready look for a cue: { name, state, move } for these lights. `base` keeps your aim points. */
export function autoLook(kind, v, fixtures, base = {}) {
  const pal = PALETTES[kind] || PALETTES.calm, colours = pal[v % pal.length];
  const mv = Array.isArray(MOVE[kind]) ? MOVE[kind][v % MOVE[kind].length] : MOVE[kind] || MOVE.calm;
  const state = {};
  fixtures.filter((f) => f.placed).forEach((f, i) => {
    const b = base[f.key] || {};
    const mover = isMover(f);
    const s = { ...b, color: colours[i % 2], intensity: DIM[kind] ?? 80 };
    if (mover) {
      s.width = kind === 'drop' ? 6 : kind === 'build' ? 14 : 30;
      s.mode = kind === 'drop' ? 'beam' : 'spot';
      s.gobo = kind === 'build' ? 'breakup' : kind === 'drop' && v % 2 ? 'dots' : 'open';
      s.prism = kind === 'drop' && v % 3 === 1 ? 3 : 0;
      s.spin = kind === 'drop' && s.gobo !== 'open' ? 'fast' : kind === 'build' ? 'slow' : 'off';
      s.move = mv.type === 'none' ? undefined : { ...mv };
    } else {
      s.move = undefined; // pars / bars: colour only
    }
    if (!s.move) delete s.move;
    state[f.key] = s;
  });
  return { name: `${(CUE_KINDS[kind] || CUE_KINDS.calm).label}${v ? ` ${v + 1}` : ''}`, state, move: { ...mv } };
}

/** Which cue is playing at time t (s). */
export function cueAt(cues, t) {
  let k = 0;
  for (let i = 0; i < cues.length; i++) if (cues[i].t <= t + 1e-3) k = i;
  return k;
}
export const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
