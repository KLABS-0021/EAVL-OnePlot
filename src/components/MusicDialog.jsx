// SX → Music for the light show.
// 1. Add a song to the music library (saved on this device, usable in any project).
// 2. Pick which 3 minutes to use (songs longer than 3 minutes).
// 3. "Make the light show": OnePlot listens for the beat and the song parts and puts a cue with a ready look at each.
// 4. Change any cue: its look (a ready one or one of your saved looks), move it a bar earlier / later, add or delete.
// Then in Overview press ♫ Music show: SHOW LIGHT plays with the song.
import { useEffect, useRef, useState } from 'react';
import { listSongs, addSong, updateSong, removeSong, restoreSong, purgeSong, songUrl, analyseSong, MAX_SONG_MB } from '../store/music.js';
import { MAX_SONG_SEC, CUE_KINDS, mmss, cueAt } from '../model/musicCues.js';
import { projectsWithSong } from '../store/storage.js';
import { askConfirm } from './Dialog.jsx';
import Backdrop from './Backdrop.jsx';

export default function MusicDialog({ project, change, looks = [], onClose }) {
  const music = project.sound.music || null;
  const [songs, setSongs] = useState([]);
  const [pickId, setPickId] = useState(music ? music.songId : null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [t, setT] = useState(0); // preview time (s, from the window start)
  const [playing, setPlaying] = useState(false);
  const [gone, setGone] = useState(null); // the song just deleted (can be brought back until this window closes)
  const goneRef = useRef([]);
  const audio = useRef(null);
  const song = songs.find((s) => s.id === pickId) || null;
  const plan = music && music.songId === pickId ? music : null;

  useEffect(() => { listSongs().then((l) => { setSongs(l); if (!pickId && l.length) setPickId(l[0].id); }, () => setErr('The songs on this device could not be read. Close this window and try again.')); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (audio.current) audio.current.pause(); goneRef.current.forEach((s) => purgeSong(s).catch(() => {})); }, []);

  async function removeIt() {
    stop();
    const here = music && music.songId === song.id;
    const other = (await projectsWithSong(song.id)).filter((p) => p.id !== project.id).map((p) => p.name);
    const used = [here && 'this project', ...other.slice(0, 3).map((n) => `“${n}”`), other.length > 3 && `${other.length - 3} more`].filter(Boolean);
    if (!(await askConfirm(`Delete “${song.name}” from this device?${used.length ? ` It is used in ${used.join(', ')}. The light cues stay, but there will be no sound.` : ''}`, 'Delete song'))) return;
    try { await removeSong(song.id); } catch { setErr('The song could not be deleted. Try again.'); return; }
    goneRef.current.push(song); setGone(song);
    const l = await listSongs(); setSongs(l); setPickId(l[0] ? l[0].id : null);
  }
  async function bringBack() {
    try { await restoreSong(gone); } catch { setErr('The song could not be brought back. Try again.'); return; }
    goneRef.current = goneRef.current.filter((s) => s.id !== gone.id);
    setSongs(await listSongs()); setPickId(gone.id); setGone(null);
  }

  async function add(e) {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (f.size > MAX_SONG_MB * 1048576) { setErr(`That file is ${Math.round(f.size / 1048576)} MB. Please use one under ${MAX_SONG_MB} MB.`); return; }
    setErr(''); setBusy('Adding the song…');
    try { const s = await addSong(f); setSongs(await listSongs()); setPickId(s.id); } catch (x) { setErr(x.message || String(x)); }
    setBusy('');
  }
  async function setWindow(start) {
    if (!song) return;
    const st = Math.max(0, Math.min(song.dur - Math.min(song.dur, MAX_SONG_SEC), start));
    const s2 = await updateSong(song.id, { start: Math.round(st), end: Math.round(Math.min(song.dur, st + MAX_SONG_SEC)) });
    setSongs((l) => l.map((x) => (x.id === s2.id ? s2 : x)));
  }
  async function make() {
    if (!song) return;
    setErr(''); setBusy('Listening to the song (beat, tempo and parts)…');
    stop();
    try {
      const r = await analyseSong(song);
      change((p) => ({ ...p, sound: { ...p.sound, music: { songId: song.id, name: song.name, start: song.start, end: song.end, ...r } } }));
    } catch (x) { setErr(x.message || String(x)); }
    setBusy('');
  }
  const setCues = (fn) => change((p) => ({ ...p, sound: { ...p.sound, music: { ...p.sound.music, cues: fn(p.sound.music.cues).sort((a, b) => a.t - b.t) } } }));

  async function play(from = t) {
    if (!song) return;
    const u = await songUrl(song); if (!u) { setErr('This song is not on this device.'); return; }
    if (!audio.current) audio.current = new Audio();
    const a = audio.current;
    if (a.src !== u) a.src = u;
    a.currentTime = song.start + from;
    try { await a.play(); setPlaying(true); } catch { setErr('Tap Play again to start the sound.'); }
  }
  function stop() { if (audio.current) audio.current.pause(); setPlaying(false); }
  useEffect(() => {
    if (!playing || !song) return undefined;
    let raf = 0;
    const tick = () => {
      const a = audio.current; if (!a) return;
      const now = a.currentTime - song.start;
      setT(Math.max(0, now));
      if (now >= song.end - song.start || a.ended) { stop(); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, song && song.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const len = song ? song.end - song.start : 0;
  const curCue = plan ? cueAt(plan.cues, t) : -1;
  return (
    <Backdrop onMouseDown={onClose}>
      <div className="dialog wide music-dlg" role="dialog" aria-label="Music for the light show" onMouseDown={(e) => e.stopPropagation()}>
        <div className="dlg-head">
          <h2>♫ Music for the light show</h2>
          <div className="grow" />
          <button className="btn" onClick={() => { stop(); onClose(); }}>Done</button>
        </div>
        <div className="music-body">
          <div className="music-lib">
            <div className="section-title">MUSIC LIBRARY (this device)</div>
            {songs.length === 0 && <p className="muted small">No songs yet. Add an MP3, M4A or WAV. Songs stay on this device and can be used in any project.</p>}
            {songs.map((s) => (
              <button key={s.id} className={'row-btn' + (s.id === pickId ? ' on' : '')} onClick={() => { stop(); setPickId(s.id); setT(0); }}>
                <span className="grow">{s.name}<span className="muted small"><br />{mmss(s.dur)}{s.dur > MAX_SONG_SEC ? ` · using ${mmss(s.start)}–${mmss(s.end)}` : ''}{music && music.songId === s.id ? ' · in this project' : ''}</span></span>
              </button>
            ))}
            <label className="btn small upload">+ Add a song<input type="file" accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg" onChange={add} /></label>
            {song && <button className="linkbtn" onClick={removeIt}>Delete “{song.name}” from this device</button>}
            {gone && <p className="small song-gone" role="status">Deleted “{gone.name}”. <button className="linkbtn" onClick={bringBack}>Undo</button></p>}
          </div>
          <div className="music-main">
            {!song && <p className="muted">Add a song to start.</p>}
            {song && (
              <>
                <h3>{song.name}</h3>
                {song.dur > MAX_SONG_SEC ? (
                  <div className="field">
                    <span>The show is up to 3 minutes. Use from <b>{mmss(song.start)}</b> to <b>{mmss(song.end)}</b> (of {mmss(song.dur)})</span>
                    <input type="range" aria-label="Start of the 3 minutes" min="0" max={Math.floor(song.dur - MAX_SONG_SEC)} step="1" value={song.start} onChange={(e) => setWindow(Number(e.target.value))} />
                    <span className="muted small">Tip: start a little before the part you like (e.g. the chorus).</span>
                  </div>
                ) : <p className="muted small">{mmss(song.dur)} long — the whole song is used.</p>}
                <div className="pair">
                  {playing ? <button className="btn small" onClick={stop}>■ Stop</button> : <button className="btn small" onClick={() => play(t)}>▶ Listen</button>}
                  <span className="mono small">{mmss(t)} / {mmss(len)}</span>
                  <button className="btn primary small" onClick={make} disabled={!!busy}>{plan ? '↻ Make the light show again' : '✨ Make the light show'}</button>
                </div>
                {busy && <p className="muted small">{busy}</p>}
                {plan && (
                  <>
                    <p className="small"><b>{plan.bpm} BPM</b> · {plan.sections.length} parts · {plan.cues.length} cues · a bar is {plan.bar.toFixed(2)} s</p>
                    <Timeline plan={plan} t={t} onSeek={(s) => { setT(s); if (playing) play(s); }} />
                    <div className="music-legend">{Object.entries(CUE_KINDS).map(([k, v]) => <span key={k}><i style={{ background: v.color }} />{v.label}</span>)}</div>
                    <div className="cue-list">
                      {plan.cues.map((c, i) => (
                        <div key={c.id} className={'cue-row' + (i === curCue && playing ? ' now' : '')}>
                          <button className="linkbtn mono" title="Listen from here" onClick={() => { setT(c.t); play(c.t); }}>{mmss(c.t)}</button>
                          <i className="cue-dot" style={{ background: (CUE_KINDS[c.kind] || CUE_KINDS.calm).color }} />
                          <select aria-label={`Look for cue ${i + 1}`} value={c.look} onChange={(e) => setCues((l) => l.map((x) => (x.id === c.id ? { ...x, look: e.target.value } : x)))}>
                            <option value="auto">Ready look: {(CUE_KINDS[c.kind] || CUE_KINDS.calm).label}{c.v ? ` ${c.v + 1}` : ''}</option>
                            {Object.entries(CUE_KINDS).filter(([k]) => k !== c.kind).map(([k, v]) => <option key={k} value={`kind:${k}`}>Ready look: {v.label}</option>)}
                            {looks.length > 0 && <optgroup label="Your saved looks">{looks.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>}
                          </select>
                          <button className="btn small" title="One bar earlier" disabled={i === 0} onClick={() => setCues((l) => l.map((x) => (x.id === c.id ? { ...x, t: Math.max(0, Math.round((x.t - plan.bar) * 100) / 100) } : x)))}>◀</button>
                          <button className="btn small" title="One bar later" disabled={i === 0} onClick={() => setCues((l) => l.map((x) => (x.id === c.id ? { ...x, t: Math.min(len - 1, Math.round((x.t + plan.bar) * 100) / 100) } : x)))}>▶</button>
                          {i > 0 && <button className="linkbtn danger" onClick={() => setCues((l) => l.filter((x) => x.id !== c.id))}>Delete</button>}
                        </div>
                      ))}
                    </div>
                    <button className="btn small" onClick={() => { const kind = (plan.sections.find((s) => s.t0 <= t && t < s.t1) || plan.sections[0]).kind; setCues((l) => [...l, { id: `c${Date.now().toString(36)}`, t: Math.round(t * 100) / 100, kind, v: l.filter((x) => x.kind === kind).length, look: 'auto' }]); }}>+ Cue at {mmss(t)}</button>
                    <p className="hint small">Next: go to <b>Overview</b> and press <b>♫ Music show</b>. SHOW LIGHT plays with the song, in 2D or 3D.</p>
                  </>
                )}
                {err && <p className="error small">{err}</p>}
              </>
            )}
            {!song && err && <p className="error small">{err}</p>}
          </div>
        </div>
      </div>
    </Backdrop>
  );
}

// The song as coloured bars (energy per bar, coloured by part), cue marks and the play line. Click to jump.
function Timeline({ plan, t, onSeek }) {
  const dur = plan.dur || 1;
  const kindAt = (x) => (plan.sections.find((s) => s.t0 <= x && x < s.t1) || plan.sections[plan.sections.length - 1]).kind;
  return (
    <svg className="music-tl" viewBox={`0 0 ${dur} 40`} preserveAspectRatio="none" onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); onSeek(Math.max(0, ((e.clientX - r.left) / r.width) * dur)); }} role="img" aria-label="Song timeline">
      <rect width={dur} height="40" fill="#0F1218" />
      {plan.bars.map((b, i) => <rect key={i} x={b.t} y={38 - 34 * Math.max(0.06, b.e)} width={Math.max(0.1, plan.bar * 0.85)} height={34 * Math.max(0.06, b.e)} fill={(CUE_KINDS[kindAt(b.t)] || CUE_KINDS.calm).color} />)}
      {plan.cues.map((c) => <rect key={c.id} x={c.t} y="0" width={dur / 400} height="40" fill="#FFFFFF" opacity="0.8" />)}
      <rect x={t} y="0" width={dur / 250} height="40" fill="#FDB022" />
    </svg>
  );
}
