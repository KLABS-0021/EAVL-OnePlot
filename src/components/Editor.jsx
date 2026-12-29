// The editor: header with department switch, left panel, plot, right panel, status bar.
import { revText } from '../model/info.js';
import Range from './Range.jsx';
import { useNarrow } from './useNarrow.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useHistory } from '../store/useHistory.js';
import { keepDraft, loadProject, saveProject, storageOk } from '../store/storage.js';
import { makeSaver } from '../store/autosave.js';
import { repairProject } from '../store/repair.js';
import { onTabs, onSaveProblem, TAB } from '../store/db.js';
import SaveBanner from './SaveBanner.jsx';
import { tidyProject, stageFits, trussLoad } from '../model/tidy.js';
import { askConfirm, tell } from './Dialog.jsx';
import { SafeBox } from './CrashScreen.jsx';
import { useLibrary, shrinkPhoto } from '../store/library.js';
import { DEPARTMENTS, newId, normalizeProject, stageRect, rotPt, runwayX, faceRot, stageFocus, snapDoor } from '../model/project.js';
import { useSettings, getSettings, setSettings } from '../store/settings.js';
import { actionFor } from '../store/shortcuts.js';
import { projectToFile } from '../store/projectFile.js';
import { loadPlanFile, rotatePlan } from '../store/planImport.js';
import { newUnderlay, applyScale, snapOrtho, finishTrace } from '../model/trace.js';
import { anyMove } from '../model/showlight.js';
import { LOOK_PALETTES, designLooks, lightsOf } from '../model/looks.js';
import { makeTruss, spreadOn, onTruss, isLinear, along, TRUSS_KINDS } from '../model/truss.js';
import { newUtilItem, cableLabel, UTIL_GROUPS, UTIL_TYPES, CABLE_TYPES } from '../model/util.js';
import UtilPanel from './UtilPanel.jsx';
import PresetsDialog from './PresetsDialog.jsx';
import { buildRig, PRESETS } from '../model/presets.js';
import { placeSaved, snapshotRig, guessMount } from '../model/savedPresets.js';
import SavePresetDialog from './SavePresetDialog.jsx';
import { seatingFor, tablesFromAuto, newTable } from '../model/seating.js';
import { numbersOf, setNumber, duplicateOf, setTruss as setTrussModel, snapToTruss, CAN_DUPLICATE } from '../model/transform.js';
import { tvMountFor } from '../model/led.js';
import { smartLight, smartSpeaker, smartSound, smartWall, smartTv, smartItem, smartUtil, stageZone } from '../model/smart.js';
import { itemType, itemHeight, movesWithStage, snapSteps, pushOut, trussClashes, itemDept, snapToTable, inItem } from '../model/items.js';
import { expandFixtures, computePatch, defaultPrefix, pinAndSet, repatchGroup, parkUnplaced, arrangeLine } from '../model/lx.js';
import NumInput from './NumInput.jsx';
import ShowLightPanel from './ShowLightPanel.jsx';
import CommandBar from './CommandBar.jsx';
import LooksBar from './LooksBar.jsx';
import TipLayer from './TipLayer.jsx';
import Backdrop from './Backdrop.jsx';
import PixelPanel from './PixelPanel.jsx';
import LibraryPanel, { DRAG_TYPE } from './LibraryPanel.jsx';
import { buildCatalog } from '../model/catalog.js';
import { deptSummaries } from '../model/summary.js';
import { emptyPixel, stripAlongLine, stripAroundBox, lookColours } from '../model/pixel.js';
import { floorAt, itemBase, settings3d } from '../three/build.js';
import { parseCommand } from '../model/commands.js';
import View3D from './View3D.jsx';
import View3DPanel from './View3DPanel.jsx';
import { beamOf, emptyShow, opticsOf, lookState } from '../model/showlight.js';
import { saveFile, safeName } from '../export/download.js';
import { buildLooksPdf, lookPngBlob } from '../export/pdf.js';
import { useSetting } from '../store/library.js';
import { createClock } from '../store/clock.js';
import { delayTimes, cableLength, SOUND_KINDS } from '../model/sound.js';
import SoundPanel from './SoundPanel.jsx';
import LedPanel from './LedPanel.jsx';
import { LedPreviewDialog } from './LedViews.jsx';
import MusicDialog from './MusicDialog.jsx';
import { autoLook, cueAt, mmss } from '../model/musicCues.js';
import { listSongs, songUrl } from '../store/music.js';
import { saveVideo, videoUrl, MAX_VIDEO_MB } from '../store/media.js';
import PlotCanvas from './PlotCanvas.jsx';
import ExportDialog from './ExportDialog.jsx';
import PdfPreview from './PdfPreview.jsx';
import VenuePanel from './VenuePanel.jsx';
import PropsPanel, { MultiEdit } from './PropsPanel.jsx';
import LxPanel from './LxPanel.jsx';
import LibraryDialog from './LibraryDialog.jsx';
import PatchDialog from './PatchDialog.jsx';
import Logo from './Logo.jsx';

const r1 = (n) => Math.round(n * 10) / 10;

// A darker shade of a department colour for text, so it reads clearly on light backgrounds (WCAG AA contrast)
// older tablets (like an iPad Mini 4) get solid panels instead of live blur, so the 3D stays smooth
const LOW_END = typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 4) <= 2;
const darkText = (hex) => { const n = parseInt(String(hex).slice(1), 16); if (Number.isNaN(n)) return hex; const f = 0.62; const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * f)); return `rgb(${c.join(',')})`; };

const DEPT_TIPS = {
  lx: 'Lighting: trusses, lights, DMX patch, SHOW LIGHT and looks (2)',
  sound: 'Sound: speakers, mics, mixers, delays and coverage (3)',
  led: 'LED walls, TVs, cameras and the vision desk (4)',
  util: 'Utilities: cable runs, power, rigging points, crew (6)',
  pixel: 'Pixel: LED tape on the stage edge, truss or podium, with effects (5)',
};

export default function Editor({ initial, unsaved = false, note = '', onClose: leave, onOpenProject }) {
  const { project, change, commit, undo, redo, reset, canUndo, canRedo } = useHistory(() => tidyProject(null, normalizeProject(initial)), tidyProject);
  const { library, update: updateLibrary } = useLibrary('oneplot:lx-library');
  if (typeof window !== 'undefined') window.__oneplot = { project, change, drop: (P, x, y) => dropPlacing(P, x, y), move: (t, x, y) => onMove(t, x, y), commit: (t) => onCommit(t), pick: (list) => { setSelOne(null); setMulti(list); }, fixtures: () => expandFixtures(project.lx, library), preset: (id, o = {}) => applyPreset(PRESETS.find((x) => x.id === id), { style: 0, seed: 1, mode: 'replace', ...o }) }; // test hook
  const { library: soundLib, update: updateSoundLib } = useLibrary('oneplot:snd-library');
  const { library: ledLib, update: updateLedLib } = useLibrary('oneplot:led-library');
  const [cableDraft, setCableDraft] = useState(null);
  const [pixelDraft, setPixelDraft] = useState(null);
  const [pixSel, setPixSel] = useState(null);
  const [libOpen, setLibOpen] = useState(false);
  const [libKey, setLibKey] = useState(null);
  const [ovPop, setOvPop] = useState(null);
  const [vid, setVid] = useState(null); // client video: null | { step: 'ask' | 'rec' | 'done', … }
  const [dept, setDept] = useState('all');
  const [tab, setTab] = useState('dept'); // kept for older calls; the left panel always shows the department
  const [venueOpen, setVenueOpen] = useState(false);
  const [view, setView] = useState('3d');        // Lab: the venue (3D) is always the starting view; 'Plan' is the flat 2D
  const [has3d, setHas3d] = useState(true);
  const [presenting, setPresenting] = useState(false); // full-screen show for clients: no menus
  const cmdRef = useRef(null);     // 3D stays loaded after the first time, so switching is instant
  const [cmd3d, setCmd3d] = useState({ type: 'fit', instant: true, open: true, n: 1 });
  const [walk3d, setWalk3d] = useState(false);
  const [appDialog, setAppDialog] = useState(null); // settings / shortcuts / about (from the OnePlot menu)
  const [zoomSignal, setZoomSignal] = useState(null);
  const clip = useRef([]); // Ctrl+C copies here
  const [cableType, setCableType] = useState('power');
  const [trace, setTrace] = useState(null);
  const [lookPlay, setLookPlay] = useState({ on: false, sec: 6 }); // play the saved looks one after another (client demo) // Trace from plan: { mode: 'scale' | 'trace', pts }
  const appSet = useSettings();
  // Switching 2D / 3D always shows the whole room.
  const show3d = (on) => { setView(on ? '3d' : '2d'); if (on) { setHas3d(true); setCmd3d({ type: 'fit', instant: true, open: true, n: Date.now() }); } else setFitSignal((n) => n + 1); setMenu(null); setAddrEdit(null); };
  const [panels, setPanels] = useState(() => { try { return { left: true, right: true, ...JSON.parse(localStorage.getItem('oneplot:panels') || '{}') }; } catch { return { left: true, right: true }; } });
  const togglePanel = (side) => setPanels((p) => { const n = { ...p, [side]: !p[side] }; if (n[side] && window.innerWidth <= 640) n[side === 'left' ? 'right' : 'left'] = false; // a phone has room for one
    try { localStorage.setItem('oneplot:panels', JSON.stringify(n)); } catch { /* ignore */ } return n; });
  const [sel, setSelOne] = useState(null);
  const [multi, setMulti] = useState([]);
  const [playing, setPlaying] = useState(false);
  const [menu, setMenu] = useState(null); // right-click / long-press menu { target, x, y }
  const [arrangeFlash, setArrangeFlash] = useState(0);
  const clock = useMemo(createClock, []); // SHOW LIGHT animation time (null = still)
  const [slBusy, setSlBusy] = useState('');
  const [looksPdf, setLooksPdf] = useState(null); // { blob, titles }: checked in the preview before it is saved
  const [logo] = useSetting('oneplot:logo', null);
  const [addrEdit, setAddrEdit] = useState(null); // { key, x, y } pop-up on the plot
  const groupStart = useRef(null);
  const setSel = (t) => { setMulti([]); setSelOne(t); };
  const [placing, setPlacing] = useState(null);
  const [ledVideo, setLedVideo] = useState(null);
  const [modelMove, setModelMove] = useState(false); // placing the 3D model with the Move / Rotate / Height tools
  const [modelInfo, setModelInfo] = useState(null); // SketchUp / 3D model: size and whether it loaded // playable link to the client video saved on this device
  const [cursor, setCursor] = useState(null);
  const [save, setSave] = useState({ state: storageOk() ? 'saved' : 'memory' }); // saved | saving | error | memory | conflict
  const [problem, setProblem] = useState(note); // something else that needs saying (a library that could not be saved, damaged parts left out)
  const [fitSignal, setFitSignal] = useState(0);
  const [dialog, setDialog] = useState(null); // 'library' | 'patch'
  const first = useRef(true);
  const synced = useRef(project);
  const projectRef = useRef(project); projectRef.current = project;
  const [saver] = useState(() => makeSaver({ save: saveProject, rev: initial.rev || 0, project, onState: (s) => setSave(s.state === 'saved' && !storageOk() ? { state: 'memory' } : s) }));
  const lx = project.lx;

  const seating = useMemo(() => seatingFor(project), [project.venue, project.items, project.info.pax, project.tables, project.lx.trusses]); // eslint-disable-line react-hooks/exhaustive-deps
  const fixtures = useMemo(() => expandFixtures(lx, library), [lx, library]);
  const patch = useMemo(() => computePatch(fixtures, lx.addr), [fixtures, lx.addr]);
  const snd = project.sound;
  const delays = useMemo(() => delayTimes(snd.items, soundLib), [snd.items, soundLib]);

  useEffect(() => {
    if (first.current) { first.current = false; if (unsaved) saver.touch(project); return; }
    if (project === synced.current) return; // just read from another tab: nothing new to save
    saver.touch(project);
  }, [project]); // eslint-disable-line react-hooks/exhaustive-deps

  // Take over the version another tab saved.
  async function takeNewer() {
    let p = null;
    try { p = tidyProject(null, repairProject(await loadProject(initial.id)).project); } catch { /* below */ }
    if (!p) { setProblem('The other version could not be read. Your work here is not lost: save it as a file.'); return; }
    synced.current = p; saver.adopt(p.rev || 0, p); reset(p); setSave({ state: 'saved' });
  }
  async function keepAsCopy() {
    const copy = { ...projectRef.current, id: newId('p'), info: { ...projectRef.current.info, event: `${projectRef.current.info.event} (copy)` } };
    delete copy.rev;
    try { const p = await saveProject(copy); saver.stop(); onOpenProject(p); } catch { setProblem('The copy could not be saved. Save your work as a file instead.'); }
  }
  useEffect(() => {
    saver.start();
    const offTabs = onTabs((m) => {
      if (m.type !== 'project' || m.id !== initial.id || m.tab === TAB) return;
      if (m.rev < 0) saver.fail('deleted'); else if (saver.clean() && m.rev > saver.rev()) takeNewer(); // nothing unsaved here: follow the other tab
    });
    const offProblem = onSaveProblem(setProblem);
    // Leaving the page: finish what is being typed, note the last edits at once, and start the save.
    const typed = () => { const el = document.activeElement; if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) { try { flushSync(() => el.blur()); } catch { /* ignore */ } } };
    const bye = () => { typed(); if (projectRef.current !== saver.last()) saver.touch(projectRef.current); if (!saver.clean() && saver.state() !== 'conflict') { keepDraft(projectRef.current, saver.rev()); saver.flush(); } };
    const hide = () => { if (document.visibilityState === 'hidden') saver.flush(); };
    const warn = (e) => { if (saver.state() === 'error' || saver.state() === 'conflict') { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('pagehide', bye); document.addEventListener('visibilitychange', hide); window.addEventListener('beforeunload', warn);
    return () => { offTabs(); offProblem(); window.removeEventListener('pagehide', bye); document.removeEventListener('visibilitychange', hide); window.removeEventListener('beforeunload', warn); saver.flush(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Back to projects: only leave once the last edit is really saved.
  async function onClose() {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    await new Promise((r) => { setTimeout(r, 30); });
    if (projectRef.current !== saver.last()) saver.touch(projectRef.current);
    if (await saver.flush() || await askConfirm('Your last changes are not saved. Leave and lose them?', 'Leave without saving')) { saver.stop(); leave(); }
  }

  // Clear a selection that no longer exists (e.g. after Undo).
  useEffect(() => {
    if (!sel) return;
    const exists = sel.kind === 'item' ? project.items.some((i) => i.id === sel.id)
      : sel.kind === 'truss' ? lx.trusses.some((t) => t.id === sel.id)
        : sel.kind === 'sitem' ? snd.items.some((i) => i.id === sel.id)
          : sel.kind === 'cable' ? snd.cables.some((c) => c.id === sel.id)
            : sel.kind === 'wall' ? project.led.walls.some((w) => w.id === sel.id)
              : sel.kind === 'screen' ? project.led.screens.some((t) => t.id === sel.id)
                : sel.kind === 'table' ? !!(project.tables && project.tables.list.some((u) => u.id === sel.id))
                : sel.kind === 'uitem' ? (project.util.items || []).some((u) => u.id === sel.id)
                  : sel.kind === 'stage' ? !!(project.venue.stage && project.venue.stage.w)
            : !!lx.placed[sel.id];
    if (!exists) setSel(null);
  }, [project, sel, lx]);

  // ---------- LX actions ----------
  const setLx = (fn, record = true) => change((p) => ({ ...p, lx: fn(p.lx) }), record);
  const lxApi = {
    setAddr: (key, a) => setLx((l) => ({ ...l, addr: pinAndSet(expandFixtures(l, library), l.addr, key, a) })),
    clearAddr: (key) => setLx((l) => { const addr = { ...l.addr }; delete addr[key]; return { ...l, addr }; }),
    autoAll: () => setLx((l) => ({ ...l, addr: {} })),
    unplace: (key) => setLx((l) => { const placed = { ...l.placed }; delete placed[key]; return { ...l, placed }; }),
    rotateFixture: (key) => setLx((l) => ({ ...l, placed: { ...l.placed, [key]: { ...l.placed[key], rot: ((l.placed[key].rot || 0) + 90) % 360 } } })),
    setTruss: (id, patch2) => setLx((l) => setTrussModel(l, id, patch2)),
    removeTruss: (id) => setLx((l) => ({ ...l, trusses: l.trusses.filter((x) => x.id !== id) })), // its lights go to the floor (model/tidy.js)
    spread: (id) => setLx((l) => {
      const t = l.trusses.find((x) => x.id === id);
      const a = ((t.angle ?? (t.dir === 'v' ? 90 : 0)) * Math.PI) / 180;
      const keys = Object.keys(l.placed).filter((k) => onTruss(l.placed[k], t))
        .sort((p, q) => ((l.placed[p].x - t.x) * Math.cos(a) + (l.placed[p].y - t.y) * Math.sin(a)) - ((l.placed[q].x - t.x) * Math.cos(a) + (l.placed[q].y - t.y) * Math.sin(a)));
      const placed = { ...l.placed };
      const spots = isLinear(t) ? null : spreadOn(t, keys.length);
      keys.forEach((k, i) => {
        const s = keys.length === 1 ? t.len / 2 : 0.4 + ((t.len - 0.8) * i) / (keys.length - 1);
        placed[k] = { ...placed[k], ...(spots ? spots[i] : along(t, s)) };
      });
      return { ...l, placed };
    }),
    addTruss: (kind) => {
      const st = stageRect(project.venue);
      const n = lx.trusses.length + 1;
      const t = makeTruss(kind === 'h' ? 'straight' : kind === 'v' ? 'boom' : kind, { id: newId('t'), n, st, venue: project.venue });
      setLx((l) => ({ ...l, trusses: [...l.trusses, t] }));
      setSel({ kind: 'truss', id: t.id });
    },
  };

  const groupsApi = {
    add: (libItem) => {
      const maxFid = lx.groups.reduce((m, g) => Math.max(m, g.fid + g.qty - 1), 100);
      const g = { id: newId('g'), lib: libItem.id, mode: 0, qty: 1, prefix: defaultPrefix(libItem.type), fid: lx.groups.length ? Math.ceil((maxFid + 1) / 100) * 100 + 1 : 101, u: 1, pos: '' };
      setLx((l) => { const next = { ...l, groups: [...l.groups, g] }; return { ...next, placed: parkUnplaced(next, library, project.venue.width) }; });
      updateLibrary((lib) => lib.map((x) => (x.id === libItem.id ? { ...x, lastUsed: Date.now() } : x)));
    },
    set: (id, patch2) => setLx((l) => {
      const groups = l.groups.map((g) => (g.id === id ? { ...g, ...patch2 } : g));
      // Lowering the quantity removes the extra fixtures from the plot and the patch.
      const g = groups.find((x) => x.id === id);
      const placed = Object.fromEntries(Object.entries(l.placed).filter(([k]) => !(k.startsWith(id + ':') && Number(k.split(':')[1]) >= g.qty)));
      const addr = Object.fromEntries(Object.entries(l.addr).filter(([k]) => !(k.startsWith(id + ':') && Number(k.split(':')[1]) >= g.qty)));
      let next = { ...l, groups, placed, addr };
      const what = patch2.u !== undefined ? 'u' : patch2.mode !== undefined || patch2.ch !== undefined ? 'mode' : null;
      if (what) next = { ...next, addr: repatchGroup(expandFixtures(next, library), addr, id, what) };
      return { ...next, placed: parkUnplaced(next, library, project.venue.width) };
    }),
    remove: (id) => setLx((l) => ({
      ...l,
      groups: l.groups.filter((g) => g.id !== id),
      placed: Object.fromEntries(Object.entries(l.placed).filter(([k]) => !k.startsWith(id + ':'))),
      addr: Object.fromEntries(Object.entries(l.addr).filter(([k]) => !k.startsWith(id + ':'))),
    })),
    place: (gid) => {
      const todo = fixtures.filter((f) => f.gid === gid && (!f.placed || f.placed.pos === 'Parking'));
      if (!todo.length) return;
      const truss = sel?.kind === 'truss' ? lx.trusses.find((t) => t.id === sel.id) : null;
      setLx((l) => {
        const placed = { ...l.placed };
        if (truss) {
          const already = Object.values(l.placed).filter((p) => onTruss(p, truss)).length;
          const total = already + todo.length;
          todo.forEach((f, i) => {
            const s = total === 1 ? truss.len / 2 : 0.4 + ((truss.len - 0.8) * (already + i)) / (total - 1);
            placed[f.key] = { ...(isLinear(truss) ? along(truss, s) : spreadOn(truss, total)[already + i]), rot: 0, pos: truss.name, tid: truss.id };
          });
        } else {
          const st = stageRect(project.venue);
          const y = st ? st.front + 1.2 : 2;
          const start = project.venue.width / 2 - ((todo.length - 1) * 1.2) / 2;
          todo.forEach((f, i) => { placed[f.key] = { x: r1(start + i * 1.2), y, rot: 0, pos: 'Floor' }; });
        }
        return { ...l, placed };
      });
      if (truss) setTimeout(() => lxApi.spread(truss.id), 0);
    },
  };

  // ---------- Sound actions ----------
  const setSnd = (fn, record = true) => change((p) => ({ ...p, sound: fn(p.sound) }), record);
  const soundApi = {
    set: (id, patch2) => setSnd((sd) => ({ ...sd, items: sd.items.map((i) => (i.id === id ? { ...i, ...patch2 } : i)) })),
    remove: (id) => setSnd((sd) => ({ ...sd, items: sd.items.filter((i) => i.id !== id) })),
    duplicate: (id) => {
      const it = snd.items.find((i) => i.id === id);
      const copy = { ...it, id: newId('s'), x: r1(it.x + 1), y: it.y, name: it.name ? it.name + ' 2' : '' };
      setSnd((sd) => ({ ...sd, items: [...sd.items, copy] }));
      return copy.id;
    },
    setCable: (id, patch2) => setSnd((sd) => ({ ...sd, cables: sd.cables.map((c) => (c.id === id ? { ...c, ...patch2 } : c)) })),
    removeCable: (id) => setSnd((sd) => ({ ...sd, cables: sd.cables.filter((c) => c.id !== id) })),
  };
  function startCable() { setSel(null); setPlacing({ type: 'cable' }); setCableDraft([]); }
  function finishCable() {
    if (cableDraft && cableDraft.length >= 2) {
      const same = snd.cables.filter((x) => (x.type || 'audio') === cableType).length;
      const c = { id: newId('c'), type: cableType, name: `${cableLabel(cableType)} ${same + 1}`, points: cableDraft, len: cableLength(cableDraft) };
      setSnd((sd) => ({ ...sd, cables: [...sd.cables, c] }));
      setSel({ kind: 'cable', id: c.id });
    }
    setCableDraft(null); setPlacing(null);
  }

  // ---------- LED actions ----------
  const setLed = (fn, record = true) => change((p) => ({ ...p, led: fn(p.led) }), record);
  const ledApi = {
    addWall: (libId) => {
      const st = stageRect(project.venue);
      const w = { id: newId('w'), name: `LED wall ${project.led.walls.length + 1}`, libId: typeof libId === 'string' ? libId : (ledLib.find((l) => l.panelW === 1000 && l.panelH === 500) || ledLib[0])?.id, cols: 8, rows: 9, strips: [], curve: 0, mount: 'ground', x: r1(st ? st.x + st.w / 2 : project.venue.width / 2), y: st ? r1(st.y + 0.6) : 1, rot: 0 };
      setLed((l) => ({ ...l, walls: [...l.walls, w] }));
      setSel({ kind: 'wall', id: w.id });
    },
    setWall: (id, patch2) => setLed((l) => ({ ...l, walls: l.walls.map((w) => (w.id === id ? { ...w, ...patch2 } : w)) })),
    removeWall: (id) => setLed((l) => ({ ...l, walls: l.walls.filter((w) => w.id !== id) })),
    duplicateWall: (id) => {
      const w = project.led.walls.find((x) => x.id === id);
      const copy = { ...w, id: newId('w'), name: w.name + ' copy', x: r1(w.x + 2), y: r1(w.y + 2) };
      setLed((l) => ({ ...l, walls: [...l.walls, copy] }));
      return copy.id;
    },
    setScreen: (id, patch2) => setLed((l) => ({ ...l, screens: l.screens.map((t) => (t.id === id ? { ...t, ...patch2 } : t)) })),
    removeScreen: (id) => setLed((l) => ({ ...l, screens: l.screens.filter((t) => t.id !== id) })),
    toggleShow: () => setLed((l) => ({ ...l, showLed: !l.showLed })),
    toggleTest: () => setLed((l) => ({ ...l, testPattern: !l.testPattern })),
    // the client's key visual: a picture (kept in the project) or a video (kept on this device)
    uploadContent: async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      // the old video stays on the device for Undo; files nobody uses are tidied away from the start page
      if (file.type.startsWith('video/')) {
        if (file.size > MAX_VIDEO_MB * 1048576) { tell(`That video is ${Math.round(file.size / 1048576)} MB. Please use one under ${MAX_VIDEO_MB} MB (a short loop or a smaller export).`); return; }
        try { const v = await saveVideo(file); setLed((l) => ({ ...l, video: v, content: null, showLed: true, testPattern: false })); } catch { tell('Could not save that video on this device.'); }
        return;
      }
      try { const r = await shrinkPhoto(file, 2400); setLed((l) => ({ ...l, content: r.url, video: null, showLed: true, testPattern: false })); } catch { tell('That picture could not be read. Try a PNG or JPG.'); }
    },
    clearContent: () => setLed((l) => ({ ...l, content: null, video: null })),
  };

  const videoKey = project.led.video && project.led.video.key;
  useEffect(() => { let off = false; videoUrl(videoKey).then((u) => { if (!off) setLedVideo(u); }, () => { if (!off) setLedVideo(null); }); return () => { off = true; }; }, [videoKey]);

  // ---------- SHOW LIGHT ----------
  const show = { ...emptyShow(), ...(lx.show || {}) };
  const slTargets = (() => {
    const m = multi.filter((t) => t.kind === 'fixture').map((t) => t.id);
    if (m.length) return { keys: m, label: 'selected' };
    if (sel && sel.kind === 'fixture') return { keys: [sel.id], label: 'selected' };
    return { keys: fixtures.filter((f) => f.placed).map((f) => f.key), label: 'all lights' };
  })();
  const slMove = (() => {
    if (slTargets.label !== 'selected') return show.move;
    const k = slTargets.keys[0];
    return (show.state && show.state[k] && show.state[k].move) || show.move;
  })();
  const slCurrent = (() => {
    const fs = slTargets.keys.map((k) => fixtures.find((z) => z.key === k)).filter(Boolean);
    const f = fs[0];
    const cur = f ? beamOf(f, show.state, project.venue) : { color: '#FFFFFF', intensity: 100, width: 20, gobo: 'open', prism: 0, mode: 'spot', spin: 'off' };
    // what these lights can do, and which settings differ between them
    const opts = fs.map((z) => opticsOf(z.lib));
    const all = fs.map((z) => beamOf(z, show.state, project.venue));
    const mixed = {};
    ['color', 'intensity', 'width', 'gobo', 'prism', 'mode', 'spin'].forEach((k) => { mixed[k] = new Set(all.map((x) => String(x[k]))).size > 1; });
    return {
      ...cur, mixed,
      zoom: opts.length ? [Math.min(...opts.map((o) => o.zoom[0])), Math.max(...opts.map((o) => o.zoom[1]))] : [2, 60],
      prisms: [...new Set(opts.flatMap((o) => o.prisms))].sort((a, b) => a - b),
      hasModes: opts.some((o) => o.modes),
      canSpin: opts.some((o) => o.prisms.length || o.style === 'beeye') || all.some((x) => x.gobo !== 'open'),
      styles: [...new Set(opts.map((o) => o.style))],
    };
  })();
  const setShow = (fn, record = true) => setLx((l) => ({ ...l, show: fn({ ...emptyShow(), ...(l.show || {}) }) }), record);
  const lookData = () => ({ project, seating, fixtures, patch, soundLib, delays, ledLib });
  // custom gobo: a client logo turned into a light / dark mask (white = light passes)
  async function makeLogoMask(src, invert) {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
    const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
    g.fillStyle = invert ? '#fff' : '#000'; g.fillRect(0, 0, N, N);
    const k = Math.min((N * 0.86) / img.width, (N * 0.86) / img.height), w = img.width * k, h = img.height * k;
    g.drawImage(img, (N - w) / 2, (N - h) / 2, w, h);
    const d = g.getImageData(0, 0, N, N), px = d.data;
    for (let i = 0; i < px.length; i += 4) {
      const lum = (0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2]) / 255;
      const on = invert ? lum < 0.5 : lum > 0.5;
      px[i] = px[i + 1] = px[i + 2] = on ? 255 : 0; px[i + 3] = on ? 255 : 0;
    }
    g.putImageData(d, 0, 0);
    return c.toDataURL('image/png');
  }
  const slApi = {
    loadLogoGobo: (file) => {
      const r = new FileReader();
      r.onload = async () => {
        try {
          // a dark logo on a light background is the usual case: auto-invert so the logo itself lets the light through
          const src = String(r.result);
          const probe = await makeLogoMask(src, false);
          const im = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = probe; });
          const cc = document.createElement('canvas'); cc.width = cc.height = 32; const gg = cc.getContext('2d'); gg.drawImage(im, 0, 0, 32, 32);
          const dd = gg.getImageData(0, 0, 32, 32).data; let lit = 0; for (let i = 3; i < dd.length; i += 4) if (dd[i] > 128) lit += 1;
          const invert = lit > 32 * 32 * 0.5;
          const data = invert ? await makeLogoMask(src, true) : probe;
          setLx((l) => ({ ...l, show: { ...emptyShow(), ...(l.show || {}), logoGobo: { name: file.name, src, data, invert } } }));
          slApi.apply({ gobo: 'logo' });
        } catch { tell('That picture could not be read. Try a PNG or JPG.'); }
      };
      r.readAsDataURL(file);
    },
    invertLogoGobo: async () => { const lg = show.logoGobo; if (!lg) return; const data = await makeLogoMask(lg.src, !lg.invert); setLx((l) => ({ ...l, show: { ...l.show, logoGobo: { ...lg, data, invert: !lg.invert } } })); },
    removeLogoGobo: () => setLx((l) => { const sh = { ...l.show }; delete sh.logoGobo; const state = Object.fromEntries(Object.entries(sh.state || {}).map(([k, v]) => [k, v && v.gobo === 'logo' ? { ...v, gobo: 'open' } : v])); return { ...l, show: { ...sh, state } }; }),
    busy: slBusy,
    commit: () => commit(),
    toggle: () => { setPlaying(false); setShow((sh) => ({ ...sh, on: !sh.on })); },
    apply: (patch2, record = true) => setShow((sh) => {
      const state = { ...sh.state };
      slTargets.keys.forEach((k) => { state[k] = { ...state[k], ...patch2 }; });
      return { ...sh, state, current: null };
    }, record),
    aimPreset: (kind) => setShow((sh) => {
      const state = { ...sh.state };
      const st = stageRect(project.venue);
      const keys = slTargets.keys;
      keys.forEach((k, i) => {
        const cur = { ...state[k] };
        const fp = (fixtures.find((f) => f.key === k) || {}).placed || { x: project.venue.width / 2, y: 3 };
        const W = Number(project.venue.width) || 30, L = Number(project.venue.length) || 20, mid = W / 2;
        const spreadOf = (j) => (keys.length > 1 ? j / (keys.length - 1) - 0.5 : 0);
        if (kind === 'reset') { delete cur.ax; delete cur.ay; delete cur.az; }
        else if (kind === 'floor') { delete cur.az; if (cur.ax === undefined) { cur.ax = fp.x; cur.ay = r1(fp.y + 3); } }
        else if (kind === 'up') { cur.ax = r1(fp.x); cur.ay = r1(fp.y); cur.az = 50; }                                    // straight up to the ceiling
        else if (kind === 'fan') { cur.ax = r1(fp.x + (fp.x - mid) * 0.8 + spreadOf(i) * 3); cur.ay = r1(fp.y + 1); cur.az = 50; } // fan out to the ceiling
        else if (kind === 'back') { cur.ax = r1(mid + spreadOf(i) * Math.min(W - 2, keys.length * 2)); cur.ay = L; cur.az = 3; }  // the back wall
        else if (kind === 'front') { cur.ax = r1(mid + spreadOf(i) * Math.min(W - 2, keys.length * 2)); cur.ay = 0; cur.az = 3; } // the front (upstage) wall
        else if (kind === 'centre') { delete cur.az; cur.ax = r1(project.venue.width / 2); cur.ay = r1(st ? st.y + st.h / 2 : 3); }
        else {
          delete cur.az;
          const spread = Math.min(project.venue.width - 2, keys.length * 1.5);
          cur.ax = r1(project.venue.width / 2 - spread / 2 + (keys.length > 1 ? (spread * i) / (keys.length - 1) : spread / 2));
          cur.ay = r1(Math.min(project.venue.length - 1, (st ? st.front : 0) + (project.venue.length - (st ? st.front : 0)) * 0.55));
        }
        state[k] = cur;
      });
      return { ...sh, state, current: null };
    }),
    // Movement: for the selected lights only (each group can have its own), or for the whole rig.
    setMove: (patch2, record = true) => setShow((sh) => {
      if (slTargets.label === 'selected') {
        const state = { ...sh.state };
        slTargets.keys.forEach((k) => { const cur = (state[k] && state[k].move) || sh.move; state[k] = { ...(state[k] || {}), move: { ...cur, ...patch2 } }; });
        return { ...sh, state };
      }
      const state = Object.fromEntries(Object.entries(sh.state || {}).map(([k, v]) => { const { move, ...rest } = v || {}; void move; return [k, rest]; }));
      return { ...sh, move: { ...sh.move, ...patch2 }, state };
    }, record),
    saveLook: (name) => setShow((sh) => {
      const l = { id: newId('look'), name: (name || '').trim() || `Look ${sh.looks.length + 1}`, state: { ...Object.fromEntries(fixtures.map((f) => [f.key, {}])), ...JSON.parse(JSON.stringify(sh.state)) }, move: { ...sh.move }, full: true };
      return { ...sh, looks: [...sh.looks, l], current: l.id };
    }),
    recallLook: (id) => setShow((sh) => { const l = sh.looks.find((z) => z.id === id); if (!l) return sh; setPlaying(anyMove({ move: l.move, state: l.state })); return { ...sh, state: lookState(l, fixtures, sh.state), move: { ...sh.move, ...l.move }, current: id }; }),
    // Designed looks (Walk-in, Speech, Show, Party) for whatever rig is on the plot; replaces earlier designed looks, keeps yours.
    designLooks: (palId) => setShow((sh) => {
      const pal = LOOK_PALETTES.find((q) => q.id === palId) || LOOK_PALETTES[0];
      const hasBeams = fixtures.some((f) => f.placed && /Beam|Hybrid|Spot/.test(f.type || ''));
      const { looks, start } = designLooks(lightsOf(fixtures, sh, lx.trusses, project.venue), pal, { idBase: newId('dl'), party: hasBeams || fixtures.some((f) => f.type === 'LED Bar') });
      setPlaying(false);
      return { ...sh, palette: pal.id, looks: [...looks, ...(sh.looks || []).filter((l) => !l.auto)], state: JSON.parse(JSON.stringify(start.state)), move: { type: 'none', speed: 1, size: 3 }, current: start.id };
    }),
    updateLook: (id) => setShow((sh) => ({ ...sh, looks: sh.looks.map((l) => (l.id === id ? { ...l, state: JSON.parse(JSON.stringify(sh.state)), move: { ...sh.move } } : l)), current: id })),
    deleteLook: (id) => setShow((sh) => ({ ...sh, looks: sh.looks.filter((l) => l.id !== id), current: sh.current === id ? null : sh.current })),
    lookPng: async (id) => {
      const l = show.looks.find((z) => z.id === id); if (!l) return;
      setSlBusy('Making the picture…');
      try { await saveFile(await lookPngBlob(lookData(), l), `${safeName(project.info.event)}_${safeName(l.name)}.png`); } finally { setSlBusy(''); }
    },
    looksPdf: async () => {
      setSlBusy('Making the looks PDF…');
      try { setLooksPdf(await buildLooksPdf(lookData(), show.looks, { logo })); } finally { setSlBusy(''); }
    },
  };
  const showLightOn = dept === 'lx' && show.on;

  // ---------- ♫ Music show (Overview): the song plays and SHOW LIGHT follows its cues ----------
  const [musicShow, setMusicShow] = useState({ on: false, t: 0, len: 0, label: '' });
  const musicRun = useRef(null); // { audio, raf, before, last }
  async function startMusicShow() {
    const m = project.sound.music; if (!m) return;
    const song = (await listSongs()).find((x) => x.id === m.songId);
    const url = await songUrl(song);
    if (!url) { tell(`The song “${m.name}” isn't on this device. Add it again in SX → ♫ Music.`); return; }
    const audio = new Audio(url);
    audio.currentTime = m.start || 0;
    const before = { state: show.state, move: show.move, on: show.on, current: show.current };
    const aims = Object.fromEntries(Object.entries(show.state || {}).map(([k, v]) => [k, { ax: v.ax, ay: v.ay }]));
    const run = { audio, raf: 0, before, last: -1 };
    musicRun.current = run;
    const len = (m.end || m.dur) - (m.start || 0);
    const lookFor = (c) => {
      if (c.look === 'auto') return autoLook(c.kind, c.v || 0, fixtures, aims);
      if (String(c.look).startsWith('kind:')) return autoLook(c.look.slice(5), c.v || 0, fixtures, aims);
      return (show.looks || []).find((l) => l.id === c.look) || autoLook(c.kind, c.v || 0, fixtures, aims);
    };
    const tick = () => {
      if (musicRun.current !== run) return;
      const t = Math.max(0, audio.currentTime - (m.start || 0));
      const k = cueAt(m.cues, t);
      if (k !== run.last) {
        run.last = k;
        const look = lookFor(m.cues[k]);
        setShow((sh) => ({ ...sh, on: true, state: lookState(look, fixtures, sh.state), move: { ...sh.move, ...(look.move || {}) }, current: null }), false);
        setPlaying(true);
        setMusicShow({ on: true, t, len, label: `${look.name} · ${m.bpm} BPM` });
      } else setMusicShow((ms) => (Math.abs(ms.t - t) > 0.25 ? { ...ms, t } : ms));
      if (t >= len || audio.ended) { stopMusicShow(); return; }
      run.raf = requestAnimationFrame(tick);
    };
    try { await audio.play(); } catch { tell('Tap ♫ Music show again to start the sound.'); musicRun.current = null; return; }
    setMusicShow({ on: true, t: 0, len, label: '' });
    run.raf = requestAnimationFrame(tick);
  }
  function stopMusicShow() {
    const run = musicRun.current; if (!run) return;
    musicRun.current = null;
    cancelAnimationFrame(run.raf); run.audio.pause();
    // put SHOW LIGHT back the way it was before the music show
    setShow((sh) => ({ ...sh, ...run.before }), false);
    setMusicShow({ on: false, t: 0, len: 0, label: '' });
  }
  useEffect(() => () => { const run = musicRun.current; if (run) { cancelAnimationFrame(run.raf); run.audio.pause(); } }, []);
  useEffect(() => { if (dept !== 'all' && musicRun.current) stopMusicShow(); }, [dept]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Drag handling for every kind of object ----------
  // ---------- Smart items: everything knows where it belongs and which way it faces (Settings → Smart items) ----------
  const smartOn = appSet.smart !== false;
  const [smartMsg, setSmartMsg] = useState(null);
  useEffect(() => { if (!smartMsg) return undefined; const t = setTimeout(() => setSmartMsg(null), 3500); return () => clearTimeout(t); }, [smartMsg]);
  const sayPlaced = (name, note) => setSmartMsg(note ? `${name}: ${note}` : null);
  const sndType = (it) => (soundLib.find((l) => l.id === it.libId) || {}).type || '';
  const smartCtx = (p = project) => { const s3 = settings3d(p); return { venue: p.venue, items: p.items, sound: p.sound.items, trusses: p.lx.trusses, placed: p.lx.placed, typeOf: sndType, ceiling: Number(p.venue.lowPoint) || Number(s3.wallH) || 6, stageH: Number(s3.stageH) || 1 }; };
  // the way a thing already on the plan would face at (x, y); null = it has no "right" way
  const smartTurn = (kind, o, x, y, p) => {
    const c = smartCtx(p);
    if (kind === 'item') return itemType(o.type).desk ? null : smartItem(o, x, y, { ...c, reach: 0.5 });
    if (kind === 'sitem') { const others = { ...c, sound: c.sound.filter((q) => q.id !== o.id) }; return o.kind === 'speaker' ? smartSpeaker(sndType(o), x, y, others) : o.kind === 'mic' ? smartSound('mic', x, y, c) : null; }
    if (kind === 'screen') return smartTv(x, y, c);
    return null;
  };
  // dragging: a thing that was facing its right way keeps facing it; one you turned by hand keeps your turn
  const keepFacing = (kind, o, x, y, p) => {
    if (!smartOn) return {};
    const was = smartTurn(kind, o, o.x, o.y, p); if (!was || was.rot === undefined) return {};
    const d = Math.abs((((Number(o.rot) || 0) - was.rot + 540) % 360) - 180);
    if (d > 3) return {};
    const now = smartTurn(kind, o, x, y, p);
    return now && now.rot !== undefined ? { rot: now.rot } : {};
  };
  const isFacing = (kind, o, p) => { const w = smartTurn(kind, o, o.x, o.y, p); return !!w && (w.rot === undefined || Math.abs((((Number(o.rot) || 0) - w.rot + 540) % 360) - 180) <= 3); };
  // aim lights: pick them, then click one spot
  const aimKeys = () => { const m = multi.filter((t) => t.kind === 'fixture').map((t) => t.id); return m.length ? m : sel && sel.kind === 'fixture' ? [sel.id] : []; };
  function startAim() { const keys = aimKeys(); if (!keys.length) { setSmartMsg('Pick one or more lights first, then press A'); return; } setPlacing({ type: 'aim', keys }); }
  function aimAt(keys, x, y, z) {
    setShow((sh) => { const state = { ...sh.state }; keys.forEach((k) => { const n = { ...state[k], ax: r1(x), ay: r1(y) }; if (z === null || z === undefined) delete n.az; else n.az = r1(z); state[k] = n; }); return { ...sh, state, current: null }; });
    setPlacing(null);
    setSmartMsg(`${keys.length} light${keys.length > 1 ? 's' : ''} aimed there`);
  }
  function onMove(target, x, y, z) {
    const gsnap = getSettings().grid;
    if (gsnap.snap && target.kind !== 'aim') { const g = gsnap.size || 1; x = Math.round(Math.round(x / g) * g * 100) / 100; y = Math.round(Math.round(y / g) * g * 100) / 100; }
    if (target.kind === 'aim') {
      // Move this light's aim; if it is part of a selection of lights, move all their aims by the same amount.
      setLx((l) => {
        const show = { ...emptyShow(), ...(l.show || {}) };
        const state = { ...show.state };
        const fx = (k) => fixtures.find((f) => f.key === k);
        const me = fx(target.id); if (!me) return l;
        const b = beamOf(me, state, project.venue);
        const dx = x - b.ax, dy = y - b.ay;
        const sel2 = multi.filter((m) => m.kind === 'fixture').map((m) => m.id);
        const keys = sel2.includes(target.id) ? sel2 : [target.id];
        // z (3D): null = on the floor / stage, a number = that height on a wall or the ceiling; left out (2D) = keep the height
        keys.forEach((k) => {
          const f = fx(k); if (!f) return; const bb = beamOf(f, state, project.venue);
          const nx = Math.max(0, Math.min(Number(project.venue.width) || 30, r1(bb.ax + dx))), ny = Math.max(0, Math.min(Number(project.venue.length) || 20, r1(bb.ay + dy)));
          const next = { ...state[k], ax: k === target.id ? r1(x) : nx, ay: k === target.id ? r1(y) : ny };
          if (z === null) delete next.az; else if (z !== undefined) next.az = Math.round(z * 10) / 10;
          state[k] = next;
        });
        return { ...l, show: { ...show, state, current: null } };
      }, false);
      return;
    }
    if (target.kind === 'stage') {
      change((p) => {
        const v = p.venue, s0 = stageRect(v);
        if (!s0) return p;
        if (target.id === 'runway') {
          // slide the runway along the stage front (worked out in the stage's own frame when it is turned)
          x = rotPt(x, y, s0.cx, s0.cy, -s0.rot).x;
          const rw = Number(v.stage.runW) || 2, centre = s0.x + (s0.w - rw) / 2;
          const nx = Math.max(s0.x, Math.min(s0.x + s0.w - rw, x));
          return { ...p, venue: { ...v, stage: { ...v.stage, runX: r1(nx - centre) } } };
        }
        // move the whole stage (kept inside the room); its steps come with it
        const nx = r1(Math.max(0, Math.min(v.width - s0.w, x))), ny = r1(Math.max(0, Math.min(v.length - s0.h, y)));
        const dx = nx - s0.x, dy = ny - s0.y;
        if (!dx && !dy) return p;
        return { ...p, venue: { ...v, stage: { ...v.stage, x: nx, y: ny } }, ...(() => { // what stands on the stage goes with it
          const on = (o) => smartOn && (stageZone(v, o.x, o.y) || {}).zone === 'stage', mv = (o) => ({ ...o, x: r1(o.x + dx), y: r1(o.y + dy) });
          return {
            items: p.items.map((i) => (movesWithStage(i) || (on(i) && itemType(i.type).group !== 'building') ? mv(i) : i)),
            sound: { ...p.sound, items: p.sound.items.map((i) => (i.mount !== 'flown' && on(i) ? mv(i) : i)) },
            led: { ...p.led, walls: p.led.walls.map((w) => (w.mount !== 'flown' && on(w) ? mv(w) : w)), screens: p.led.screens.map((t) => (on(t) ? mv(t) : t)) },
            lx: { ...p.lx, placed: Object.fromEntries(Object.entries(p.lx.placed).map(([k, q]) => [k, q.pos === 'Floor' && on(q) ? mv(q) : q])) },
          };
        })() };
      }, false);
      return;
    }
    if (target.kind === 'pstrip') { pixApi.moveTo(target.id, x, y); return; }
    if (target.kind === 'ppoint') { const [sid, i] = String(target.id).split(':'); setPixel((px) => ({ ...px, strips: px.strips.map((st) => (st.id !== sid ? st : liftStrip({ ...st, points: st.points.map((q, k) => (k === Number(i) ? { ...q, x: r1(x), y: r1(y) } : q)) }))) }), false); return; }
    if (target.kind === 'item') change((p) => {
      const me = p.items.find((i) => i.id === target.id);
      if (!me) return p;
      // a table takes what sits on it along (mixer, desk, laptop…)
      const onTop = itemType(me.type).top ? (q) => Math.abs(q.x - me.x) <= me.w / 2 + 0.05 && Math.abs(q.y - me.y) <= me.h / 2 + 0.05 && !(q.rot && me.rot) : () => false;
      const dx = x - me.x, dy = y - me.y;
      // a riser takes the people and instruments standing on it along
      const deck = smartOn && ['riser', 'drumriser', 'roundstage'].includes(me.type);
      const onDeck = (q) => deck && q.id !== me.id && !['riser', 'drumriser', 'roundstage', 'steps'].includes(q.type) && (!q.type || itemType(q.type).group !== 'building') && inItem(me, q.x, q.y);
      const carry = (q) => (onTop(q) ? { ...q, x: r1(q.x + dx), y: r1(q.y + dy) } : q);
      const items = p.items.map((i) => {
        if (i.id !== target.id) return itemType(i.type).desk ? carry(i) : onDeck(i) ? { ...i, x: r1(i.x + dx), y: r1(i.y + dy) } : i;
        if (i.type === 'steps') { const sn = snapSteps(p.venue, i, x, y); if (sn) return { ...i, ...sn }; } // steps never leave the stage edge
        if (i.type === 'door') { const sn = snapDoor(p.venue, p.items, x, y); if (sn) return { ...i, ...sn }; } // doors stay in a wall, the opening follows them
        return { ...i, x, y, ...keepFacing('item', i, x, y, p) };
      });
      const sitems = itemType(me.type).top || deck ? p.sound.items.map((q) => (q.kind === 'console' ? carry(q) : onDeck(q) && q.mount !== 'flown' ? { ...q, x: r1(q.x + dx), y: r1(q.y + dy) } : q)) : p.sound.items;
      return { ...p, items, sound: sitems === p.sound.items ? p.sound : { ...p.sound, items: sitems } };
    }, false);
    else if (target.kind === 'uitem') change((p) => ({ ...p, util: { ...p.util, items: p.util.items.map((u) => (u.id === target.id ? { ...u, x, y } : u)) } }), false);
    else if (target.kind === 'table') change((p) => (p.tables ? { ...p, tables: { ...p.tables, list: p.tables.list.map((u) => (u.id === target.id ? { ...u, x, y } : u)) } } : p), false);
    else if (target.kind === 'wall') setLed((l) => ({ ...l, walls: l.walls.map((w) => (w.id === target.id ? { ...w, x, y } : w)) }), false);
    else if (target.kind === 'screen') setLed((l) => ({ ...l, screens: l.screens.map((t) => (t.id === target.id ? { ...t, x, y, ...(t.mount === 'Wall' ? {} : keepFacing('screen', t, x, y, project)) } : t)) }), false);
    else if (target.kind === 'sitem') setSnd((sd) => {
      const me = sd.items.find((i) => i.id === target.id); if (!me) return sd;
      const tops = smartOn && me.kind === 'speaker' && sndType(me) === 'Subwoofer'; // a sub takes the top on its pole along
      return { ...sd, items: sd.items.map((i) => (i.id === target.id ? { ...i, x, y, ...keepFacing('sitem', i, x, y, project) } : tops && i.mount === 'sub' && Math.hypot(i.x - me.x, i.y - me.y) < 0.15 ? { ...i, x, y } : i)) };
    }, false);
    else if (target.kind === 'fixture') setLx((l) => ({ ...l, placed: { ...l.placed, [target.id]: { ...l.placed[target.id], x, y } } }), false);
    else if (target.kind === 'truss') setLx((l) => {
      const t = l.trusses.find((z) => z.id === target.id);
      const dx = r1(x - t.x), dy = r1(y - t.y);
      const placed = Object.fromEntries(Object.entries(l.placed).map(([k, p]) => [k, onTruss(p, t) ? { ...p, x: r1(p.x + dx), y: r1(p.y + dy) } : p]));
      return { ...l, trusses: l.trusses.map((z) => (z.id === target.id ? { ...z, x, y } : z)), placed };
    }, false);
  }
  function onCommit(target) {
    if (target.kind === 'sitem') { // a mixer let go near a table lands on the table
      const it = project.sound.items.find((i) => i.id === target.id);
      const sn = it && it.kind === 'console' ? snapToTable(project.items, it.x, it.y, 0.9, 0.6) : null;
      if (smartOn && it && it.kind === 'speaker' && sndType(it) === 'Point source top' && it.mount !== 'flown') { // let go on a sub: up on its pole; taken off it: on a stand
        const w = smartSpeaker('Point source top', it.x, it.y, smartCtx());
        if (w.mount === 'sub' || it.mount === 'sub') { change((p) => ({ ...p, sound: { ...p.sound, items: p.sound.items.map((i) => (i.id === target.id ? { ...i, x: w.x, y: w.y, mount: w.mount } : i)) } }), false); sayPlaced('Speaker', w.note); }
      }
      if (sn && (sn.x !== it.x || sn.y !== it.y)) change((p) => ({ ...p, sound: { ...p.sound, items: p.sound.items.map((i) => (i.id === target.id ? { ...i, x: sn.x, y: sn.y } : i)) } }), false);
    }
    if (target.kind === 'item') { // desk gear lands on a table; anything dropped inside another solid item slides out beside it
      const it0 = project.items.find((i) => i.id === target.id);
      const sn = it0 && itemType(it0.type).desk ? snapToTable(project.items, it0.x, it0.y, it0.w, it0.h, it0.id) : null;
      const w = smartOn && it0 && !itemType(it0.type).desk && !['door', 'steps'].includes(it0.type) && !it0.stageDrape && isFacing('item', it0, project) ? smartItem(it0, it0.x, it0.y, { ...smartCtx(), reach: 0.5 }) : null;
      if (w && (w.x !== it0.x || w.y !== it0.y)) { change((p) => ({ ...p, items: p.items.map((i) => (i.id === target.id ? { ...i, x: w.x, y: w.y, ...(w.rot !== undefined ? { rot: w.rot } : {}) } : i)) }), false); commit(); return; }
      const it = sn ? { ...it0, x: sn.x, y: sn.y } : it0;
      if (sn && (sn.x !== it0.x || sn.y !== it0.y)) change((p) => ({ ...p, items: p.items.map((i) => (i.id === target.id ? { ...i, x: sn.x, y: sn.y } : i)) }), false);
      const out = it && !sn && pushOut(it, project.items);
      if (out) change((p) => ({ ...p, items: p.items.map((i) => (i.id === target.id ? { ...i, ...out } : i)) }), false);
    }
    if (target.kind === 'fixture') {
      setLx((l) => { const p = l.placed[target.id]; const f = fixtures.find((q) => q.key === target.id) || {}; const others = Object.fromEntries(Object.entries(l.placed).filter(([k]) => k !== target.id)); const q = smartOn ? smartLight(f.type, p.x, p.y, { venue: project.venue, trusses: l.trusses, placed: others, reach: 0.6 }) : null; const s = q ? { x: q.x, y: q.y, pos: q.pos } : snapToTruss(p.x, p.y, l.trusses); return { ...l, placed: { ...l.placed, [target.id]: { ...p, ...s } } }; }, false);
    }
    commit();
  }

  function place(x, y, raw, P = placing) {
    if (P?.type === 'aim') { aimAt(P.keys, x, y, null); return; }
    const sc = smartCtx();
    if (P?.type === 'util') {
      const it = newUtilItem(P.id, x, y, (project.util.items || []).filter((i) => i.type === P.id).length);
      if (smartOn) { const { note, ...w } = smartUtil(P.id, x, y, { ...sc, w: it.w, h: it.h }); Object.assign(it, w); sayPlaced(it.name, note); }
      change((p) => ({ ...p, util: { ...p.util, items: [...(p.util.items || []), it] } }));
      setSel({ kind: 'uitem', id: it.id });
      return;
    }
    if (P?.type === 'scale' && trace) {
      const pts = [...trace.pts, [raw.x, raw.y]];
      setTrace({ ...trace, pts });
      if (pts.length >= 2) setPlacing(null); // now type the real distance in the Venue panel
      return;
    }
    if (P?.type === 'trace' && trace) {
      const prev = trace.pts[trace.pts.length - 1];
      let pt = snapOrtho(prev, [Math.round(raw.x * 100) / 100, Math.round(raw.y * 100) / 100]);
      const first = trace.pts[0];
      if (first && trace.pts.length >= 3 && Math.hypot(pt[0] - first[0], pt[1] - first[1]) < 0.6) { traceApi.finish(trace.pts); return; }
      setTrace({ ...trace, pts: [...trace.pts, pt] });
      return;
    }
    if (P?.type === 'cable') { setCableDraft((d) => [...(d || []), { x, y }]); return; }
    if (P?.type === 'pixel') { setPixelDraft((d) => [...(d || []), { x, y, z: Math.round(Math.max(0.02, floorAt(project, settings3d(project), x, y)) * 100) / 100 }]); return; }
    if (P?.type === 'tv') {
      const sf = stageFocus(project.venue); // TVs turn to the stage when placed, test pattern on so you can see them
      const t = { id: newId('tv'), name: `Screen ${project.led.screens.length + 1}`, size: 65, use: 'DSM', mount: tvMountFor('DSM'), x, y, rot: faceRot(x, y, sf.x, sf.y), pattern: true };
      if (smartOn) { const { note, ...w } = smartTv(x, y, sc); Object.assign(t, w); sayPlaced('TV', note); }
      setLed((l) => ({ ...l, screens: [...l.screens, t] }));
      setSel({ kind: 'screen', id: t.id });
      return;
    }
    if (P?.type === 'sound') {
      const sf = stageFocus(project.venue);
      const tsn = P.kind === 'console' ? snapToTable(project.items, x, y, 0.9, 0.6) : null; // a mixer goes on the table
      if (P.kind === 'console') setSmartMsg(tsn && smartOn ? 'Mixer: on the table, faces the stage' : null);
      if (tsn) { x = tsn.x; y = tsn.y; }
      const base = { id: newId('s'), kind: P.kind, x, y, rot: P.kind === 'console' ? (smartOn ? smartSound('amp', x, y, sc).rot : faceRot(x, y, sf.x, sf.y, true, -1)) : 0, name: '' };
      const it = P.kind === 'speaker' ? { ...base, libId: P.libId, mount: 'ground', height: '' } : P.kind === 'mic' ? { ...base, micType: 'Wired' } : base;
      if (smartOn && P.kind !== 'console') {
        const { note, ...w } = P.kind === 'speaker' ? smartSpeaker(sndType(it), x, y, sc) : smartSound(P.kind, x, y, sc);
        Object.assign(it, w); sayPlaced(P.kind === 'speaker' ? sndType(it) || 'Speaker' : (SOUND_KINDS.find((k) => k.id === P.kind) || {}).label, note);
      }
      setSnd((sd) => ({ ...sd, items: [...sd.items, it] }));
      setSel({ kind: 'sitem', id: it.id });
      if (['console', 'stagebox'].includes(P.kind)) setPlacing(null);
      return;
    }
    if (P?.type === 'ledwall') {
      const st = stageRect(project.venue);
      const w = { id: newId('w'), name: `LED wall ${project.led.walls.length + 1}`, libId: P.libId, cols: 8, rows: 9, strips: [], curve: 0, mount: 'ground', x: r1(x), y: r1(y), rot: 0 };
      if (st) { const f = stageFocus(project.venue); if (y > st.front) w.rot = faceRot(x, y, f.x, f.y + 40); }
      if (smartOn) { const { note, ...q } = smartWall(ledLib.find((l) => l.id === P.libId), x, y, sc); Object.assign(w, q); sayPlaced('LED wall', note); } // off the stage: still face the audience
      setLed((l) => ({ ...l, walls: [...l.walls, w] }));
      setSel({ kind: 'wall', id: w.id });
      return;
    }
    if (P?.type === 'fixture') { addFixtureAt(P.libId, x, y); return; }
    const t = itemType(P.id);
    const sf = stageFocus(project.venue);
    let it = { id: newId('i'), type: t.id, x, y, w: t.w, h: t.h, rot: t.face ? faceRot(x, y, sf.x, sf.y, t.face === 'operator') : 0, name: '' };
    if (smartOn && !t.desk) { const { note, ...w } = smartItem(it, x, y, sc); it = { ...it, ...w, rot: w.rot !== undefined ? w.rot : it.rot }; sayPlaced(t.label, note); }
    if (t.id === 'door') { const sn = snapDoor(project.venue, project.items, x, y); if (sn) it = { ...it, ...sn }; }
    if (t.desk) { const sn = snapToTable(project.items, x, y, t.w, t.h); setSmartMsg(sn && smartOn ? `${t.label}: on the table` : null); if (sn) it = { ...it, x: sn.x, y: sn.y, rot: sn.table.rot ? Number(sn.table.rot) : it.rot }; } // on the table, never under it
    if (t.id === 'steps') { const sn = snapSteps(project.venue, it, x, y); if (sn) it = { ...it, ...sn }; }
    change((p) => ({ ...p, items: [...p.items, it] }));
    setSel({ kind: 'item', id: it.id });
    if (['console', 'foyer', 'foyerout', 'label', 'riser', 'scaffold'].includes(t.id)) setPlacing(null);
  }

  // ---------- Many selected at once ----------
  function onGroupStart(listArg) {
    const list = Array.isArray(listArg) ? listArg : multi;
    const ids = (k) => new Set(list.filter((m) => m.kind === k).map((m) => m.id));
    const tr = lx.trusses.filter((t) => ids('truss').has(t.id));
    const fxSel = ids('fixture');
    const followers = Object.entries(lx.placed).filter(([k, p]) => !fxSel.has(k) && tr.some((t) => onTruss(p, t))).map(([k]) => k);
    groupStart.current = {
      items: project.items.filter((i) => ids('item').has(i.id)).map((i) => [i.id, i.x, i.y]),
      trusses: tr.map((t) => [t.id, t.x, t.y]),
      fixtures: [...fxSel, ...followers].filter((k) => lx.placed[k]).map((k) => [k, lx.placed[k].x, lx.placed[k].y]),
      sitems: snd.items.filter((i) => ids('sitem').has(i.id)).map((i) => [i.id, i.x, i.y]),
      cables: snd.cables.filter((c) => ids('cable').has(c.id)).map((c) => [c.id, c.points]),
      walls: project.led.walls.filter((w) => ids('wall').has(w.id)).map((w) => [w.id, w.x, w.y]),
      screens: project.led.screens.filter((t) => ids('screen').has(t.id)).map((t) => [t.id, t.x, t.y]),
      tables: ((project.tables && project.tables.list) || []).filter((u) => ids('table').has(u.id)).map((u) => [u.id, u.x, u.y]),
      uitems: (project.util.items || []).filter((u) => ids('uitem').has(u.id)).map((u) => [u.id, u.x, u.y]),
      fxSel,
    };
  }
  function onGroupMove(dx, dy) {
    const gsnap = getSettings().grid;
    if (gsnap.snap) { const q = gsnap.size || 1; dx = Math.round(dx / q) * q; dy = Math.round(dy / q) * q; }
    const g = groupStart.current;
    if (!g) return;
    const at = (list) => new Map(list.map(([id, x, y]) => [id, { x: r1(x + dx), y: r1(y + dy) }]));
    const mv = (arr, m) => arr.map((o) => (m.has(o.id) ? { ...o, ...m.get(o.id) } : o));
    const items = at(g.items), trusses = at(g.trusses), fxs = at(g.fixtures), sit = at(g.sitems), walls = at(g.walls), screens = at(g.screens), tables = at(g.tables || []), uitems = at(g.uitems || []);
    const cables = new Map(g.cables.map(([id, pts]) => [id, pts.map((q) => ({ x: r1(q.x + dx), y: r1(q.y + dy) }))]));
    change((p) => ({
      ...p,
      items: mv(p.items, items),
      lx: { ...p.lx, trusses: mv(p.lx.trusses, trusses), placed: Object.fromEntries(Object.entries(p.lx.placed).map(([k, q]) => [k, fxs.has(k) ? { ...q, ...fxs.get(k) } : q])) },
      sound: { ...p.sound, items: mv(p.sound.items, sit), cables: p.sound.cables.map((c) => (cables.has(c.id) ? { ...c, points: cables.get(c.id) } : c)) },
      led: { ...p.led, walls: mv(p.led.walls, walls), screens: mv(p.led.screens, screens) },
      ...(p.tables && tables.size ? { tables: { ...p.tables, list: mv(p.tables.list, tables) } } : {}),
      ...(uitems.size ? { util: { ...p.util, items: mv(p.util.items, uitems) } } : {}),
    }), false);
  }
  function onGroupEnd() {
    const g = groupStart.current;
    groupStart.current = null;
    if (g && g.fxSel.size) {
      // Selected lights: on a truss if they now sit on one, otherwise Floor (lights riding on a moved truss keep it).
      setLx((l) => {
        const placed = { ...l.placed };
        g.fxSel.forEach((k) => { const q = placed[k]; if (q) placed[k] = { ...q, pos: snapToTruss(q.x, q.y, l.trusses).pos || 'Floor' }; });
        return { ...l, placed };
      }, false);
    }
    commit();
  }
  // ---------- Light groups (like Canva: grouped items always move together) ----------
  const plotGroups = (lx.plotGroups || []).map((g) => ({
    ...g,
    members: g.members.filter((m) => (m.kind === 'fixture' ? fixtures.some((f) => f.key === m.id) : m.kind === 'truss' ? lx.trusses.some((t) => t.id === m.id) : false)),
  })).filter((g) => g.members.length >= 2);
  const groupFor = (t) => plotGroups.find((g) => g.members.some((m) => m.kind === t.kind && m.id === t.id));
  function makeGroup(list) {
    const members = list.filter((m) => m.kind === 'fixture' || m.kind === 'truss');
    if (members.length < 2) return;
    const id = newId('pg');
    const key = (m) => m.kind + ':' + m.id;
    const inNew = new Set(members.map(key));
    setLx((l) => {
      // a light belongs to one group only: take it out of any old group
      const old = (l.plotGroups || []).map((g) => ({ ...g, members: g.members.filter((m) => !inNew.has(key(m))) })).filter((g) => g.members.length >= 2);
      return { ...l, plotGroups: [...old, { id, name: `Group ${old.length + 1}`, members }] };
    });
    setSelOne(null); setMulti(members);
  }
  function ungroup(gid) { setLx((l) => ({ ...l, plotGroups: (l.plotGroups || []).filter((g) => g.id !== gid) })); }
  function renameGroup(gid, name) { setLx((l) => ({ ...l, plotGroups: (l.plotGroups || []).map((g) => (g.id === gid ? { ...g, name: name.trim() || g.name } : g)) })); }
  const selectedGroup = multi.length > 1 ? plotGroups.find((g) => g.members.length === multi.length && g.members.every((m) => multi.some((x) => x.kind === m.kind && x.id === m.id))) : null;

  // Arrow keys: nudge what is selected (0.1 m, Shift = 1 m). One undo step per press.
  function nudge(dx, dy) {
    const list = multi.length > 1 ? multi : sel && sel.kind !== 'cable' ? [sel] : [];
    if (!list.length) return;
    onGroupStart(list);
    onGroupMove(dx, dy);
    onGroupEnd();
  }
  // Line up the selected lights with an exact gap.
  function arrangeSelected({ dir, gap, order }) {
    const keys = new Set(multi.filter((m) => m.kind === 'fixture').map((m) => m.id));
    const items = fixtures.filter((f) => keys.has(f.key) && f.placed).map((f) => ({ key: f.key, type: f.type, x: f.placed.x, y: f.placed.y }));
    if (items.length < 2) return;
    const at = arrangeLine(items, { dir, gap: Number(gap) || 1, order });
    setLx((l) => {
      const placed = { ...l.placed };
      Object.entries(at).forEach(([k, q]) => {
        const pos = q.y < 0 ? 'Parking' : snapToTruss(q.x, q.y, l.trusses).pos || 'Floor';
        placed[k] = { ...placed[k], x: q.x, y: q.y, pos };
      });
      return { ...l, placed };
    });
  }

  function selectAllInDept() {
    const list = [];
    if (dept === 'all') project.items.forEach((i) => list.push({ kind: 'item', id: i.id }));
    if (dept === 'all' && project.tables) project.tables.list.forEach((u) => list.push({ kind: 'table', id: u.id }));
    if (dept === 'util' || dept === 'all') { (project.util.items || []).forEach((u) => list.push({ kind: 'uitem', id: u.id })); if (dept === 'util') snd.cables.forEach((c) => list.push({ kind: 'cable', id: c.id })); }
    if (dept === 'all' || dept === 'lx') { lx.trusses.forEach((t) => list.push({ kind: 'truss', id: t.id })); fixtures.filter((f) => f.placed).forEach((f) => list.push({ kind: 'fixture', id: f.key })); }
    if (dept === 'all' || dept === 'sound') { snd.items.forEach((i) => list.push({ kind: 'sitem', id: i.id })); snd.cables.forEach((c) => list.push({ kind: 'cable', id: c.id })); }
    if (dept === 'all' || dept === 'led') { project.led.walls.forEach((w) => list.push({ kind: 'wall', id: w.id })); project.led.screens.forEach((t) => list.push({ kind: 'screen', id: t.id })); }
    setSelOne(null); setMulti(list);
  }
  function deleteMany() {
    const has = (k, id) => multi.some((m) => m.kind === k && m.id === id);
    change((p) => ({
      ...p,
      items: p.items.filter((i) => !has('item', i.id)),
      lx: { ...p.lx, trusses: p.lx.trusses.filter((t) => !has('truss', t.id)), placed: Object.fromEntries(Object.entries(p.lx.placed).filter(([k]) => !has('fixture', k))) },
      sound: { ...p.sound, items: p.sound.items.filter((i) => !has('sitem', i.id)), cables: p.sound.cables.filter((c) => !has('cable', c.id)) },
      led: { ...p.led, walls: p.led.walls.filter((w) => !has('wall', w.id)), screens: p.led.screens.filter((t) => !has('screen', t.id)) },
      ...(p.tables ? { tables: { ...p.tables, list: p.tables.list.filter((u) => !has('table', u.id)) } } : {}),
      util: { ...p.util, items: (p.util.items || []).filter((u) => !has('uitem', u.id)) },
    }));
    setMulti([]);
  }

  function deleteSelected() {
    if (multi.length > 1) { deleteMany(); return; }
    if (!sel) return;
    if (sel.kind === 'item') change((p) => ({ ...p, items: p.items.filter((i) => i.id !== sel.id) }));
    if (sel.kind === 'truss') lxApi.removeTruss(sel.id);
    if (sel.kind === 'fixture') lxApi.unplace(sel.id);
    if (sel.kind === 'sitem') soundApi.remove(sel.id);
    if (sel.kind === 'cable') soundApi.removeCable(sel.id);
    if (sel.kind === 'wall') ledApi.removeWall(sel.id);
    if (sel.kind === 'screen') ledApi.removeScreen(sel.id);
    if (sel.kind === 'uitem') change((p) => ({ ...p, util: { ...p.util, items: p.util.items.filter((u) => u.id !== sel.id) } }));
    if (sel.kind === 'table') change((p) => (p.tables ? { ...p, tables: { ...p.tables, list: p.tables.list.filter((u) => u.id !== sel.id) } } : p));
    if (sel.kind === 'pstrip') { pixApi.remove(sel.id); setPixSel(null); }
    if (sel.kind === 'stage') return; // the stage is changed in Venue, not deleted here
    setSel(null);
  }

  // Single-key shortcuts (see the Keyboard shortcuts list in the OnePlot menu)
  // Run a keyboard shortcut (keys can be changed in the OnePlot menu → Keyboard shortcuts)
  function runAction(act, e) {
    const busy = !!dialog || !!appDialog || !!vid; // no shortcuts behind the video window or while it records
    const walking = view === '3d' && walk3d;
    const go = () => { e.preventDefault(); return true; };
    switch (act) {
      case 'undo': return busy ? false : (undo(), go());
      case 'redo': return busy ? false : (redo(), go());
      case 'selectAll': return busy ? false : (selectAllInDept(), go());
      case 'group': return busy ? false : (makeGroup(multi), go());
      case 'ungroup': { if (busy) return false; const g = selectedGroup || (sel && groupFor(sel)); if (g) ungroup(g.id); return go(); }
      case 'duplicate': return busy || !sel ? false : (duplicateTarget(sel), go());
      case 'copy': { if (busy || !(sel || multi.length)) return false; const l = multi.length > 1 ? multi : [sel]; clip.current = l.filter((t) => CAN_DUPLICATE.includes(t.kind)); return true; }
      case 'paste': return busy || !clip.current.length ? false : (pasteClip(), go());
      case 'delete':
        if (!busy && sel && sel.kind === 'ppoint') { // one corner: remove just that corner (a strip keeps at least 2)
          const [sid, i] = String(sel.id).split(':');
          setPixel((px) => ({ ...px, strips: px.strips.map((st) => (st.id !== sid || st.points.length <= 2 ? st : { ...st, points: st.points.filter((_, k) => k !== Number(i)) })) }));
          setSel(null); return go();
        }
        if (!busy && multi.length <= 1 && dept === 'pixel' && !venueOpen && pixSel && (!sel || sel.kind === 'pstrip')) { pixApi.remove(pixSel); setPixSel(null); setSel(null); return go(); }
        return busy || !(sel || multi.length > 1) ? false : (deleteSelected(), go());
      case 'save': return (saveProjectFile(), go());
      case 'export': setPlacing(null); setDialog('export'); return go();
      case 'help': setAppDialog('shortcuts'); return go();
      case 'command': if (busy) return false; cmdRef.current?.focus(); return go();
      case 'present': if (busy) return false; (presenting ? setPresenting(false) : enterPresent()); return go();
      default: break;
    }
    if (busy || walking) return false;
    if (act === 'venue') { openVenue(); return go(); }
    if (act.startsWith('dept')) { const d = DEPARTMENTS[Number(act.slice(4)) - 1]; if (d) switchDept(d.id); return go(); }
    if (act === 'toggle3d') { show3d(view !== '3d'); return go(); }
    if (act === 'grid') { setSettings({ grid: { show: !getSettings().grid.show } }); return go(); }
    if (act === 'fit') { if (view === '3d') setCmd3d({ type: 'fit', n: Date.now() }); else setFitSignal((n) => n + 1); return go(); }
    if ((act === 'zoomIn' || act === 'zoomOut') && view !== '3d') { setZoomSignal({ dir: act === 'zoomOut' ? -1 : 1, n: Date.now() }); return go(); }
    if (act === 'focus' && view === '3d') { setCmd3d({ type: 'focus', n: Date.now() }); return go(); }
    if (act === 'aim') { startAim(); return go(); }
    if (act === 'library') { setLibOpen((o) => !o); return go(); }
    if (act === 'bird') { // from any tab: jump to the 3D bird's-eye view of the whole room
      if (view !== '3d') { show3d(true); setTimeout(() => setCmd3d({ type: 'preset', name: 'bird', n: Date.now() }), 500); } else setCmd3d({ type: 'preset', name: 'bird', n: Date.now() });
      return go();
    }
    if (act.startsWith('tool') && view === '3d') { setCmd3d({ type: 'tool', name: act.slice(4).toLowerCase(), n: Date.now() }); return go(); }
    return false;
  }
  function openVenue() { setDept('all'); setVenueOpen(true); setPanels((p) => ({ ...p, left: true, ...(window.innerWidth <= 640 ? { right: false } : {}) })); setPlacing(null); setSel(null); }
  function saveProjectFile() { saveFile(new Blob([projectToFile(project, { lx: library, sound: soundLib, led: ledLib })], { type: 'application/json' }), `${safeName(project.info.event)}.oneplot.json`); }
  function pasteClip() {
    let p = project; const made = [];
    clip.current.forEach((t) => { const r = duplicateOf(p, t); if (r.target !== t) { p = r.project; made.push(r.target); } });
    if (!made.length) return;
    change(() => p);
    clip.current = made; // paste again = another copy next to this one
    if (made.length === 1) setSel(made[0]); else { setSelOne(null); setMulti(made); }
  }

  // ---------- Light presets ----------
  function applyPreset(preset, { style, seed, mode }) {
    const maxFid = lx.groups.reduce((m, g) => Math.max(m, g.fid + g.qty - 1), 100);
    const fidStart = mode === 'add' && lx.groups.length ? Math.ceil((maxFid + 1) / 100) * 100 + 1 : 101;
    const r = preset.saved
      ? placeSaved(preset.saved, { venue: project.venue, library, idBase: newId('my'), fidStart })   // a team / my preset, fitted to this stage
      : buildRig(preset, { venue: project.venue, stageH: Number((project.view3d && project.view3d.stageH) ?? 1), library, style, seed, idBase: newId('rig'), fidStart });
    setLx((l) => {
      const sh = { ...emptyShow(), ...(l.show || {}) };
      if (mode === 'add') return { ...l, groups: [...l.groups, ...r.groups], trusses: [...l.trusses, ...r.trusses], placed: { ...l.placed, ...r.placed }, show: { ...sh, on: true, state: { ...sh.state, ...r.state } } };
      return { ...l, groups: r.groups, trusses: r.trusses, placed: r.placed, addr: {}, plotGroups: [], show: { ...sh, on: true, state: r.state, move: r.move || { type: 'none', speed: 1, size: 3 }, looks: r.looks || [], current: r.current || null, palette: r.palette || null } };
    });
    setDialog(null); setSel(null); setMulti([]);
    setPlaying(true);
    setFitSignal((n) => n + 1);
  }

  // ---------- Trace from plan ----------
  const setUnderlay = (patch) => change((p) => ({ ...p, venue: { ...p.venue, underlay: patch === null ? null : { ...p.venue.underlay, ...patch } } }));
  const traceApi = {
    state: trace,
    async load(file, page = 1) {
      const pic = await loadPlanFile(file, page);
      change((p) => ({ ...p, venue: { ...p.venue, underlay: newUnderlay(p.venue, pic) } }));
      traceApi.startScale();
      setFitSignal((n) => n + 1);
      return pic;
    },
    startScale() { setSel(null); setMulti([]); setTrace({ mode: 'scale', pts: [] }); setPlacing({ type: 'scale' }); },
    applyScale(m) { const [a, b] = trace.pts; change((p) => ({ ...p, venue: { ...p.venue, underlay: applyScale(p.venue.underlay, a, b, m) } })); setTrace(null); setPlacing(null); setFitSignal((n) => n + 1); },
    startTrace() { setSel(null); setMulti([]); setTrace({ mode: 'trace', pts: [] }); setPlacing({ type: 'trace' }); },
    undoPoint() { setTrace((t) => (t ? { ...t, pts: t.pts.slice(0, -1) } : t)); if (trace && trace.mode === 'scale') setPlacing({ type: 'scale' }); },
    finish(pts = trace && trace.pts) { if (!pts || pts.length < 3) return; change((p) => finishTrace(p, pts)); setTrace(null); setPlacing(null); setFitSignal((n) => n + 1); },
    cancel() { setTrace(null); setPlacing(null); },
    set: setUnderlay,
    remove() { setUnderlay(null); setTrace(null); setPlacing(null); },
    async rotate() { const u = project.venue.underlay; if (!u) return; const r = await rotatePlan(u.src); setUnderlay({ src: r.src, w: u.h, h: u.w }); },
  };
  const traceDraft = trace ? { mode: trace.mode, pts: trace.pts, hint: trace.mode === 'scale' ? (trace.pts.length === 0 ? 'Click one end of a length you know' : trace.pts.length === 1 ? 'Click the other end' : '') : trace.pts.length === 0 ? 'Click the first corner' : trace.pts.length >= 3 ? 'Next corner · click the first corner to finish' : 'Next corner' } : null;

  // Trusses higher than the lowest point of the ceiling (chandeliers, beams)
  const lowPoint = Number(project.venue.lowPoint) || 0;
  const tooHigh = lowPoint > 0 ? lx.trusses.filter((t) => Number(t.trim ?? 6) + 0.3 > lowPoint) : [];
  const clashes = trussClashes(lx.trusses, project.items, Number((project.view3d && project.view3d.wallH) ?? 6));

  // ---------- Exact numbers (right panel) and the 3D Move / Rotate / Height / Scale tools ----------
  const numOpts = { ledLib, soundLib, fixtures };
  function onSet(target, patch) {
    if (!target) return;
    change((p) => Object.entries(patch).reduce((pp, [field, value]) => setNumber(pp, target, field, value, numOpts), p));
  }
  // edit many at once (right panel when several things are selected)
  const multiEditApi = {
    numbers: (t) => numbersOf(project, t, numOpts),
    setNumber: (field, value) => change((p) => multi.reduce((pp, t) => setNumber(pp, t, field, value, numOpts), p)),
    setFields: (kind, patch) => change((p) => {
      const ids = new Set(multi.filter((t) => t.kind === kind).map((t) => t.id));
      const up = (list) => list.map((x) => (ids.has(x.id) ? { ...x, ...patch } : x));
      if (kind === 'item') return { ...p, items: up(p.items) };
      if (kind === 'screen') return { ...p, led: { ...p.led, screens: up(p.led.screens) } };
      if (kind === 'wall') return { ...p, led: { ...p.led, walls: up(p.led.walls) } };
      if (kind === 'sitem') return { ...p, sound: { ...p.sound, items: up(p.sound.items) } };
      if (kind === 'uitem') return { ...p, util: { ...p.util, items: up(p.util.items || []) } };
      return p;
    }),
    faceStage: () => change((p) => {
      const f = stageFocus(p.venue);
      const turn = (x, rot) => ({ ...x, rot });
      const items = p.items.map((i) => { if (!multi.some((t) => t.kind === 'item' && t.id === i.id)) return i; const T = itemType(i.type); return turn(i, faceRot(i.x, i.y, f.x, f.y, T.face === 'operator')); });
      const screens = p.led.screens.map((x) => (multi.some((t) => t.kind === 'screen' && t.id === x.id) ? turn(x, faceRot(x.x, x.y, f.x, f.y)) : x));
      const isMonitor = (x) => /monitor|wedge/i.test(((soundLib.find((l) => l.id === x.libId) || {}).type) || '');
      // the FOH desk and the speakers turn their backs to the stage (they face the room); monitors and mics face the stage
      const sitems = p.sound.items.map((x) => (multi.some((t) => t.kind === 'sitem' && t.id === x.id) ? turn(x, faceRot(x.x, x.y, f.x, f.y, x.kind === 'console' || (x.kind === 'speaker' && !isMonitor(x)), -1)) : x));
      return { ...p, items, led: { ...p.led, screens }, sound: { ...p.sound, items: sitems } };
    }),
  };
  function duplicateTarget(target) {
    if (!target || !CAN_DUPLICATE.includes(target.kind)) return;
    const res = duplicateOf(project, target);
    change(() => res.project);
    setSel(res.target);
  }
  function rotate90(target) {
    const n = numbersOf(project, target, numOpts);
    if (n && n.rot !== undefined) onSet(target, { rot: n.rot + 90 });
  }
  // Tables edited by hand
  const tablesApi = {
    manual: !!project.tables,
    makeManual: () => change((p) => ({ ...p, tables: tablesFromAuto(p) })),
    backToAuto: () => { change((p) => { const { tables, ...rest } = p; void tables; return rest; }); setSel(null); setMulti([]); },
    add: () => { const t = newTable(project); change((p) => ({ ...p, tables: { ...p.tables, list: [...p.tables.list, t] } })); setSel({ kind: 'table', id: t.id }); },
  };

  useEffect(() => {
    const onKey = (e) => {
      const ae = document.activeElement; // ticked checkboxes, buttons and file pickers don't stop shortcuts
      const typing = !!ae && (ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || (ae.tagName === 'INPUT' && !['checkbox', 'radio', 'file', 'button', 'range', 'color'].includes(ae.type)) || ae.isContentEditable);
      const mod = e.ctrlKey || e.metaKey;
      const act = typing ? null : actionFor(e);
      if (act && runAction(act, e)) { /* handled */ }
      else if (e.key.startsWith('Arrow') && !(view === '3d' && walk3d) && !typing && !dialog && (sel || multi.length > 1)) {
        e.preventDefault();
        const st = e.shiftKey ? 1 : 0.1;
        nudge(e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0, e.key === 'ArrowUp' ? -st : e.key === 'ArrowDown' ? st : 0);
      }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && (sel || multi.length > 1) && !typing && !dialog) { e.preventDefault(); deleteSelected(); }
      else if (e.key === 'Enter' && cableDraft && !typing) { e.preventDefault(); finishCable(); }
      else if (e.key === 'Enter' && pixelDraft && !typing) { e.preventDefault(); pixDraw.finish(); }
      else if (e.key === 'Escape' && !dialog) { if (presenting) setPresenting(false); setTrace(null); setPlacing(null); setSel(null); setCableDraft(null); setPixelDraft(null); setPixSel(null); setAddrEdit(null); setMenu(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const fixturesRef = useRef(fixtures); fixturesRef.current = fixtures;
  // say it once when the stage no longer fits in the room
  const fits = useMemo(() => stageFits(project.venue), [project.venue]);
  const fitted = useRef(fits);
  useEffect(() => { if (fitted.current && !fits) setSmartMsg('⚠ The stage goes through the walls. Fix it in Venue → Stage'); fitted.current = fits; }, [fits]);
  const heavy = useMemo(() => lx.trusses.map((t) => ({ t, l: trussLoad(t, fixtures) })).filter((z) => z.l.over), [lx.trusses, fixtures]);
  // Look playlist: step through the saved looks every few seconds (a mini show for the client)
  useEffect(() => {
    if (!lookPlay.on || !(show.looks && show.looks.length)) return undefined;
    setPlaying(true);
    const id = setInterval(() => setShow((sh) => {
      const n = sh.looks.length; if (!n) return sh;
      const cur = sh.looks.findIndex((l) => l.id === sh.current);
      const l = sh.looks[(cur + 1) % n];
      return { ...sh, state: lookState(l, fixturesRef.current, sh.state), move: { ...sh.move, ...(l.move || {}) }, current: l.id };
    }, false), Math.max(2, Number(lookPlay.sec) || 6) * 1000);
    return () => clearInterval(id);
  }, [lookPlay.on, lookPlay.sec, show.looks && show.looks.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const anySpin = Object.values(show.state || {}).some((x) => x && x.spin && x.spin !== 'off');
    const anyShow = show.on && (dept === 'lx' || dept === 'all');
    if (!playing || !anyShow || (!anyMove(show) && !anySpin)) { clock.set(null); return undefined; }
    let raf = 0, last = 0;
    const t0 = performance.now();
    const tick = (now) => {
      if (now - last > 33) { last = now; clock.set((now - t0) / 1000); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, show.on, dept, show.move?.type, show.state, clock]);

  function switchDept(id) {
    setDept(id);
    if (id === 'all' && view === '3d') setTimeout(() => setCmd3d({ type: 'preset', name: 'bird', n: Date.now() }), 0);
    setFitSignal((n) => n + 1);
    if (view === '3d') setCmd3d({ type: 'fit', instant: true, n: Date.now() });
    setVenueOpen(false);
    setMulti([]);
    setAddrEdit(null);
    setTab('dept');
    setPlacing(null);
    setSel(null);
    setCableDraft(null);
  }

  // Right-click / long-press menu (2D and 3D): keep the selection if the item is in it, otherwise select it (or its group).
  function openMenu(target, x, y, in3d) {
    if (target.kind === 'aim') { setSettings({ aimDots: false }); return; } // right-click an aim ball: hide them all at once
    const inSel = multi.some((m) => m.kind === target.kind && m.id === target.id);
    if (!inSel) { const g = groupFor(target); if (g) { setSelOne(null); setMulti(g.members); } else setSel(target); }
    setMenu({ target, x, y, in3d });
  }

  const d = DEPARTMENTS.find((x) => x.id === dept);
  const deptTab = dept !== 'all' && !venueOpen;
  void tab;
  const selTruss = sel?.kind === 'truss' ? lx.trusses.find((t) => t.id === sel.id) : null;
  const unplaced = fixtures.filter((f) => !f.placed).length;

  // placing items and drawing cables happen on the flat plan, so Lab switches to Plan for them
  // placing from the Library works in 3D too; only cables and tracing need the 2D plan
  const PLACE_3D = ['item', 'util', 'sound', 'tv', 'ledwall', 'fixture', 'pixel', 'aim'];
  useEffect(() => { if (((placing && !PLACE_3D.includes(placing.type)) || cableDraft || traceDraft) && view === '3d') show3d(false); }, [placing, cableDraft, traceDraft]); // eslint-disable-line react-hooks/exhaustive-deps
  const place3d = (x, y, z) => { if (!placing) return; if (placing.type === 'aim') { aimAt(placing.keys, x, y, z); return; } if (placing.type === 'pixel') { setPixelDraft((d) => [...(d || []), { x: r1(x), y: r1(y), z: Math.round(z * 100) / 100 }]); return; } place(r1(x), r1(y), { x, y }); if (['ledwall', 'tv'].includes(placing.type)) setPlacing(null); };
  // Doors: picking one in 3D flies the camera to it; open / close from the floating button or the right panel.
  const selDoor = sel && sel.kind === 'item' ? project.items.find((i) => i.id === sel.id && i.type === 'door') : null;
  useEffect(() => { if (selDoor && view === '3d') setCmd3d({ type: 'focusOn', t: { kind: 'item', id: selDoor.id }, n: Date.now() }); }, [selDoor && selDoor.id, view]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggleDoor = (id) => change((p) => ({ ...p, items: p.items.map((i) => (i.id === id ? { ...i, open: !i.open } : i)) }));
  const lookAtItem = (id) => { setSel({ kind: 'item', id }); if (view !== '3d') show3d(true); setTimeout(() => setCmd3d({ type: 'focusOn', t: { kind: 'item', id }, n: Date.now() }), view === '3d' ? 0 : 600); };
  useEffect(() => { if (sel && (sel.kind === 'pstrip' || sel.kind === 'ppoint')) setPixSel(String(sel.id).split(':')[0]); }, [sel]);
  // click anything: the right panel opens on its own so it can be changed at once
  useEffect(() => { if ((sel || multi.length > 1) && !panels.right) setPanels((p) => ({ ...p, right: true, ...(window.innerWidth <= 640 ? { left: false } : {}) })); }, [sel, multi.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // Each tab moves only its own things; Overview is look-only.
  const canEdit = (t) => {
    if (!t || presenting) return false;
    const itemOf = () => project.items.find((i) => i.id === t.id) || {};
    if (venueOpen) return t.kind === 'stage' || t.kind === 'table' || (t.kind === 'item' && (itemDept(itemOf()) === 'venue' || itemOf().type === 'scaffold'));
    const mine = t.kind === 'item' && itemDept(itemOf()) === dept;
    switch (dept) {
      case 'lx': return t.kind === 'fixture' || t.kind === 'truss' || t.kind === 'aim' || mine;
      case 'sound': return t.kind === 'sitem' || mine;
      case 'led': return t.kind === 'wall' || t.kind === 'screen' || mine;
      case 'util': return t.kind === 'uitem' || t.kind === 'cable';
      case 'pixel': return t.kind === 'pstrip' || t.kind === 'ppoint';
      default: return false; // Overview
    }
  };
  // ---------- OnePlot Lab: present mode, command bar, layout ----------
  function enterPresent() {
    setPresenting(true); setMenu(null); setAddrEdit(null);
    if (view !== '3d') show3d(true);
    if (!show.on && fixtures.length) slApi.toggle();
    if (dept !== 'lx' && dept !== 'all') switchDept('all');
  }
  // ---------- Library: one place to add anything (search, favourites, drag onto the plan) ----------
  function addFixtureAt(libId, x, y) {
    const lib = library.find((l) => l.id === libId);
    if (!lib) return;
    // on a truss when dropped close to one, else on the floor
    let pos = 'Floor', px = x, py = y;
    for (const t of lx.trusses) {
      if (!isLinear(t)) continue;
      const a = along(t, 0), b = along(t, t.len), L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const k = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / (L * L)));
      const qx = a.x + (b.x - a.x) * k, qy = a.y + (b.y - a.y) * k;
      if (Math.hypot(qx - x, qy - y) < 0.6) { pos = t.name; px = qx; py = qy; break; }
    }
    let frot = 0;
    if (smartOn) { const q = smartLight(lib.type, x, y, { ...smartCtx(), reach: 0.9 }); pos = q.pos; px = q.x; py = q.y; frot = q.rot; sayPlaced(lib.model, pos === 'Floor' ? 'on the floor' : `hung on ${pos}`); }
    setLx((l) => {
      const g0 = l.groups.find((g) => g.lib === libId && g.fromLibrary);
      const placed = { ...l.placed };
      if (g0) {
        placed[`${g0.id}:${g0.qty}`] = { x: r1(px), y: r1(py), rot: frot, pos };
        return { ...l, groups: l.groups.map((g) => (g.id === g0.id ? { ...g, qty: g.qty + 1 } : g)), placed };
      }
      const maxFid = l.groups.reduce((m, g) => Math.max(m, g.fid + g.qty - 1), 100);
      const g = { id: newId('g'), lib: libId, mode: 0, qty: 1, prefix: defaultPrefix(lib.type), fid: l.groups.length ? Math.ceil((maxFid + 1) / 100) * 100 + 1 : 101, u: 1, pos: '', fromLibrary: true };
      placed[`${g.id}:0`] = { x: r1(px), y: r1(py), rot: frot, pos };
      return { ...l, groups: [...l.groups, g], placed };
    });
    updateLibrary((libs) => libs.map((z) => (z.id === libId ? { ...z, lastUsed: Date.now() } : z)));
  }
  const DEPT_OF_PLACING = (P) => (P.type === 'fixture' ? 'lx' : P.type === 'sound' ? 'sound' : P.type === 'tv' || P.type === 'ledwall' ? 'led' : P.type === 'util' ? 'util' : P.type === 'pixel' ? 'pixel' : P.type === 'item' ? itemDept({ type: P.id }) : 'venue');
  /** Show the tab that owns the thing (so it can be moved and edited at once), without moving the camera. */
  function goTab(id) {
    if (id === 'venue') { setDept('all'); setVenueOpen(true); } else { setDept(id); setVenueOpen(false); }
    setTab('dept'); setMulti([]);
  }
  function dropPlacing(P, x, y) {
    if (!P) return;
    goTab(DEPT_OF_PLACING(P));
    if (P.type === 'pixel') { setPixelDraft([{ x: r1(x), y: r1(y) }]); setPlacing({ type: 'pixel' }); return; }
    place(r1(x), r1(y), { x, y }, P);
    setPlacing(null);
  }
  function pickFromLibrary(P) { // click instead of drag: then tap the plan to place
    goTab(DEPT_OF_PLACING(P));
    if (P.type === 'pixel') { pixDraw.start(); return; }
    if (P.type === 'ledwall' && view !== '3d') { setPlacing(P); return; }
    setPlacing(P); setSel(null);
  }
  const catalog = useMemo(() => buildCatalog({ fixtures: library, speakers: soundLib, panels: ledLib }), [library, soundLib, ledLib]);
  const libRecent = appSet.libRecent || [];
  const libPick = (P, key) => { setLibKey(key); setSettings({ libRecent: [key, ...libRecent.filter((k) => k !== key)].slice(0, 10) }); pickFromLibrary(P); };
  const libDrop = (data, x, y) => { if (!data || !data.placing) return; setSettings({ libRecent: [data.key, ...libRecent.filter((k) => k !== data.key)].slice(0, 10) }); dropPlacing(data.placing, x, y); };
  const libFavs = appSet.libFavs || [];
  const toggleFav = (key) => setSettings({ libFavs: libFavs.includes(key) ? libFavs.filter((k) => k !== key) : [...libFavs, key] });

  // ---------- one-click client video ----------
  // sound: null | { kind: 'song' } (the project's song, lights follow its cues) | { kind: 'file', file } (any sound file)
  async function recordVideo(secs, playLooks, sound) {
    let audio = null, songCues = null;
    if (sound && sound.kind === 'song' && project.sound.music) {
      const m = project.sound.music;
      const song = (await listSongs()).find((x) => x.id === m.songId);
      const url = await songUrl(song);
      if (!url) { setVid({ step: 'done', err: `The song “${m.name}” isn't on this device. Add it again in SX → ♫ Music, or pick a sound file.` }); return; }
      audio = { url, start: m.start || 0 };
      if (m.cues && m.cues.length) songCues = m;
    } else if (sound && sound.kind === 'file' && sound.file) audio = { url: URL.createObjectURL(sound.file), start: 0, revoke: true };
    const aims = Object.fromEntries(Object.entries(show.state || {}).map(([k, v]) => [k, { ax: v.ax, ay: v.ay }]));
    const lookFor = (c) => {
      if (c.look === 'auto') return autoLook(c.kind, c.v || 0, fixtures, aims);
      if (String(c.look).startsWith('kind:')) return autoLook(c.look.slice(5), c.v || 0, fixtures, aims);
      return (show.looks || []).find((l) => l.id === c.look) || autoLook(c.kind, c.v || 0, fixtures, aims);
    };
    let lastCue = -1;
    const before = { aim: appSet.aimDots, view, showOn: show.on, playing };
    const beforeShow = JSON.parse(JSON.stringify(lx.show || {}));
    setSettings({ aimDots: false });
    if (view !== '3d') show3d(true);
    if (fixtures.length && !show.on) slApi.toggle();
    const looks = playLooks && !songCues ? (show.looks || []) : [];
    let lastLook = -1, lastPct = -1;
    setVid({ step: 'rec', u: 0, secs });
    setTimeout(() => setCmd3d({
      type: 'record', secs, n: Date.now(), audio,
      onTick: (u) => {
        if (songCues && fixtures.length) { const k = cueAt(songCues.cues, u * secs); if (k !== lastCue && k >= 0) { lastCue = k; const l = lookFor(songCues.cues[k]); setShow((sh) => ({ ...sh, on: true, state: lookState(l, fixtures, sh.state), move: { ...sh.move, ...(l.move || {}) }, current: null }), false); setPlaying(true); } }
        if (looks.length) { const i = Math.min(looks.length - 1, Math.floor(u * looks.length)); if (i !== lastLook) { lastLook = i; const l = looks[i]; setShow((sh) => ({ ...sh, state: lookState(l, fixtures, sh.state), move: { ...sh.move, ...l.move }, current: l.id }), false); } }
        const pct = Math.round(u * 100); if (pct !== lastPct) { lastPct = pct; setVid((v) => (v && v.step === 'rec' ? { ...v, u } : v)); }
      },
      onDone: async (blob, ext, err) => {
        setSettings({ aimDots: before.aim });
        setShow(() => beforeShow, false); // the looks played in the film; put the show back as it was
        setPlaying(before.playing);
        if (!before.showOn && fixtures.length) setTimeout(() => setShow((sh) => ({ ...sh, on: false }), false), 0);
        if (before.view !== '3d') show3d(false);
        if (!blob) { setVid({ step: 'done', err: err || 'The video could not be made.' }); return; }
        const name = `${safeName(project.info.event || 'OnePlot')}_video.${ext}`;
        setVid({ step: 'done', ext, size: blob.size, name, blob });
      },
    }), view !== '3d' ? 900 : 100);
  }

  // ---------- Pixel tab: LED tape strips ----------
  const pixel = project.pixel || emptyPixel();
  const setPixel = (fn, record = true) => change((p) => ({ ...p, pixel: fn(p.pixel || emptyPixel()) }), record);
  // LED tape never goes under the stage (or under anything): a corner below the surface it is over is lifted onto it
  const liftStrip = (st) => {
    const s3 = settings3d(project);
    const points = st.points.map((q) => { const surf = floorAt(project, s3, q.x, q.y), z = q.z ?? st.z ?? 0; return z < surf - 0.005 ? { ...q, z: Math.round((surf + 0.005) * 1000) / 1000 } : q; });
    return points.some((q, i) => q !== st.points[i]) ? { ...st, points } : st;
  };
  const pixApi = {
    add: (strip) => { const st = liftStrip(strip); setPixel((px) => ({ ...px, strips: [...px.strips, st] })); setPixSel(st.id); },
    set: (id, patch) => setPixel((px) => ({ ...px, strips: px.strips.map((x) => (x.id === id ? liftStrip({ ...x, ...patch }) : x)) })),
    remove: (id) => setPixel((px) => ({ ...px, strips: px.strips.filter((x) => x.id !== id) })),
    duplicate: (id) => { const o = pixel.strips.find((x) => x.id === id); if (!o) return null; const c = { ...o, id: newId('px'), name: o.name + ' copy', points: o.points.map((q) => ({ x: r1(q.x + 0.5), y: r1(q.y + 0.5) })) }; pixApi.add(c); return c.id; },
    moveTo: (id, x, y) => setPixel((px) => ({ ...px, strips: px.strips.map((st) => { if (st.id !== id || !st.points.length) return st; const dx = x - st.points[0].x, dy = y - st.points[0].y; return liftStrip({ ...st, points: st.points.map((q) => ({ ...q, x: r1(q.x + dx), y: r1(q.y + dy) })) }); }) }), false),
  };
  const s3d = settings3d(project);
  const nextName = (base) => { const n = pixel.strips.filter((x) => x.name.startsWith(base)).length; return n ? `${base} ${n + 1}` : base; };
  const pixQuick = {
    hasStage: !!stageRect(project.venue),
    trusses: lx.trusses.filter((t) => isLinear(t) || t.kind === 'circle'),
    items: project.items.filter((i) => ['rostrum', 'riser', 'runway', 'ibm', 'oblong', 'djbooth', 'bar', 'registration', 'fohtable', 'scaffold', 'roundstage', 'backdrop', 'flightcase'].includes(i.type)).map((i) => ({ id: i.id, label: i.name || itemType(i.type).label })),
    stage: () => { // along the front edge of the stage; with a runway, round its sides and front too
      const st = stageRect(project.venue); if (!st) return;
      const sv = project.venue.stage || {}, f = st.front + 0.01;
      const e0 = st.front - 0.04, z0 = s3d.stageH + 0.005; // on top of the stage, along its front lip
      let pts = [{ x: st.x + 0.04, y: e0 }, { x: st.x + st.w - 0.04, y: e0 }];
      if (sv.shape === 'T' && sv.runW > 0 && sv.runD > 0) { const rx = runwayX(project.venue), rw = Number(sv.runW), rd = Number(sv.runD); pts = [{ x: st.x + 0.04, y: e0 }, { x: rx - 0.04, y: e0 }, { x: rx + 0.04, y: e0 }, { x: rx + 0.04, y: e0 + rd }, { x: rx + rw - 0.04, y: e0 + rd }, { x: rx + rw - 0.04, y: e0 }, { x: rx + rw + 0.04, y: e0 }, { x: st.x + st.w - 0.04, y: e0 }].filter((q, i, arr) => i === 0 || Math.hypot(q.x - arr[i - 1].x, q.y - arr[i - 1].y) > 0.02); }
      pts = pts.map((q) => ({ ...q, z: z0 }));
      if (st.rot) pts = pts.map((q) => rotPt(q.x, q.y, st.cx, st.cy, st.rot));
      pixApi.add({ ...stripAlongLine(newId('px'), nextName('Stage edge'), pts[0], pts[1], z0), points: pts.map((q) => ({ x: Math.round(q.x * 100) / 100, y: Math.round(q.y * 100) / 100, z: q.z })) });
    },
    truss: (id) => {
      const t = lx.trusses.find((x) => x.id === id); if (!t) return;
      const z = Math.max(0.3, Number(t.trim ?? 6)); // the truss middle, on the side facing the audience (not under it)
      if (t.kind === 'circle') { const R = t.len / 2 + 0.16, n = 24; pixApi.add({ ...stripAroundBox(newId('px'), nextName(t.name + ' tape'), { x: 0, y: 0, w: 0, h: 0 }, z), points: Array.from({ length: n }, (_, i) => ({ x: r1(t.x + Math.cos((i / n) * Math.PI * 2) * R), y: r1(t.y + Math.sin((i / n) * Math.PI * 2) * R) })), effect: 'chase' }); return; }
      const b = along(t, t.len), L = Math.hypot(b.x - t.x, b.y - t.y) || 1;
      let nx = -(b.y - t.y) / L, ny = (b.x - t.x) / L; if (ny < 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; } // towards the audience
      pixApi.add({ ...stripAlongLine(newId('px'), nextName(t.name + ' tape'), { x: t.x + nx * 0.16, y: t.y + ny * 0.16 }, { x: b.x + nx * 0.16, y: b.y + ny * 0.16 }, z), effect: 'wave' });
    },
    item: (id) => {
      const it = project.items.find((i) => i.id === id); if (!it) return;
      const z = itemBase(project, s3d, it) + itemHeight(it, s3d.stageH) - 0.03;
      const a = ((Number(it.rot) || 0) * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
      const corner = (lx0, ly0) => ({ x: r1(it.x + lx0 * c - ly0 * sn), y: r1(it.y + lx0 * sn + ly0 * c) });
      const hw = it.w / 2 + 0.01, hh = it.h / 2 + 0.01;
      pixApi.add({ ...stripAroundBox(newId('px'), nextName((it.name || itemType(it.type).label) + ' tape'), { x: 0, y: 0, w: 0, h: 0 }, z), points: [corner(-hw, -hh), corner(hw, -hh), corner(hw, hh), corner(-hw, hh)] });
    },
  };
  const pixDraw = {
    start: () => { setSel(null); setPixelDraft([]); setPlacing({ type: 'pixel' }); },
    finish: () => {
      const pts = pixelDraft || [];
      if (pts.length >= 2) { const z0 = pts[0].z ?? Math.max(0.02, floorAt(project, s3d, pts[0].x, pts[0].y)); pixApi.add({ ...stripAlongLine(newId('px'), nextName('LED tape'), pts[0], pts[1], r1(z0)), points: pts.map((q) => (q.z !== undefined ? { x: r1(q.x), y: r1(q.y), z: q.z } : { x: r1(q.x), y: r1(q.y) })) }); }
      setPixelDraft(null); setPlacing(null);
    },
    cancel: () => { setPixelDraft(null); setPlacing(null); },
  };
  const curLook = (show.looks || []).find((l) => l.id === show.current);
  const pixelCtx = { colors: lookColours(curLook || { state: show.state }), bpm: musicShow.on && project.sound.music ? project.sound.music.bpm : null, songT: musicShow.on ? musicShow.t : undefined };

  // plain-words commands ("add 6 beams on front truss"); missing parts are guessed and shown
  function addLights(lib, n, trussId) {
    const maxFid = lx.groups.reduce((m, g) => Math.max(m, g.fid + g.qty - 1), 100);
    const g = { id: newId('g'), lib: lib.id, mode: 0, qty: n, prefix: defaultPrefix(lib.type), fid: lx.groups.length ? Math.ceil((maxFid + 1) / 100) * 100 + 1 : 101, u: 1, pos: '' };
    setLx((l) => {
      const t = l.trusses.find((x) => x.id === trussId);
      const st = stageRect(project.venue);
      let spots;
      if (t) spots = isLinear(t) ? Array.from({ length: n }, (_, i) => along(t, (t.len * (i + 0.5)) / n)) : spreadOn(t, n);
      else { const x0 = st ? st.x + 0.6 : 1, w = st ? st.w - 1.2 : project.venue.width - 2, y = st ? st.front + 0.6 : 2; spots = Array.from({ length: n }, (_, i) => ({ x: r1(x0 + (n === 1 ? w / 2 : (w * i) / (n - 1))), y: r1(y) })); }
      const placed = { ...l.placed };
      spots.forEach((p, i) => { placed[`${g.id}:${i}`] = { x: r1(p.x), y: r1(p.y), rot: smartOn && lib.type === 'LED Bar' && t && isLinear(t) ? ((Math.round(Number(t.angle ?? (t.dir === 'v' ? 90 : 0))) % 360) + 360) % 360 : 0, pos: t ? t.name : 'Floor' }; });
      return { ...l, groups: [...l.groups, g], placed };
    });
    updateLibrary((libs) => libs.map((x) => (x.id === lib.id ? { ...x, lastUsed: Date.now() } : x)));
  }
  const parseTyped = (q) => {
    const r = parseCommand(q, { trusses: lx.trusses, library });
    if (!r) return null;
    const run = r.kind === 'downlights' ? () => change((p) => ({ ...p, view3d: { ...(p.view3d || {}), downlights: r.n } }))
      : r.kind === 'house'
      ? () => change((p) => ({ ...p, view3d: { ...(p.view3d || {}), house: r.level } }))
      : () => { if (dept !== 'lx' || venueOpen) switchDept('lx'); addLights(r.lib, r.n, r.truss ? r.truss.id : null); };
    return { id: 'typed', label: '✨ ' + r.label, group: r.guessed && r.guessed.length ? 'Guessed: ' + r.guessed.join(', ') : 'Do it', disabled: r.kind === 'lights' && !r.lib, run };
  };
  const inDept = (id, fn) => () => { if (id === 'venue') openVenue(); else if (dept !== id || venueOpen) switchDept(id); fn && fn(); };
  const commands = [
    { id: 'go-venue', label: 'Venue: room, stage and seating', group: 'Go to', keywords: 'room stage seating', run: openVenue },
    ...DEPARTMENTS.map((x) => ({ id: 'go-' + x.id, label: x.label, group: 'Go to', keywords: { all: 'overview everything', lx: 'lighting lights', sound: 'sx sound audio speakers', led: 'led video screens', util: 'utilities power cable', pixel: 'pixel led tape strip madrix' }[x.id], run: () => switchDept(x.id) })),
    { id: 'plan', label: '2D plan', group: 'View', keywords: '2d plan drawing flat', run: () => show3d(false), top: view === '3d' },
    { id: 'venue3d', label: '3D view', group: 'View', keywords: '3d venue model', run: () => show3d(true), top: view !== '3d' },
    { id: 'present', label: 'Present the show (full screen)', group: 'View', keywords: 'present client boss show demo fullscreen', run: enterPresent, top: true },
    { id: 'fit', label: 'Fit to screen', group: 'View', keywords: 'zoom fit whole room', run: () => (view === '3d' ? setCmd3d({ type: 'fit', n: Date.now() }) : setFitSignal((n) => n + 1)) },
    { id: 'presets', label: 'Light presets', group: 'LX', keywords: 'rig preset lights truss', run: inDept('lx', () => setDialog('presets')), top: true },
    { id: 'savepreset', label: 'Save this rig as a preset', group: 'LX', keywords: 'save preset team', disabled: !lx.groups.length, run: inDept('lx', () => setDialog('savepreset')) },
    { id: 'library', label: 'Fixture library', group: 'LX', keywords: 'fixtures lights library add', run: inDept('lx', () => setDialog('library')) },
    { id: 'patch', label: 'DMX patch', group: 'LX', keywords: 'dmx address universe patch', run: inDept('lx', () => setDialog('patch')), top: true },
    { id: 'clientvideo', label: 'Convert to video (fly-through, with music)', group: 'Files', keywords: 'video convert movie mp4 whatsapp client fly through record music sound song audio', run: () => setVid({ step: 'ask' }) },
    { id: 'aimhere', label: 'Aim the selected lights at one spot', group: 'LX', keywords: 'aim focus point lights', disabled: !aimKeys().length, run: startAim },
    { id: 'aimballs', label: appSet.aimDots !== false ? 'Hide the aim balls' : 'Show the aim balls', group: 'LX', keywords: 'aim ball pointer dots hide show', run: () => setSettings({ aimDots: appSet.aimDots === false }) },
    { id: 'showlight', label: show.on ? 'Turn SHOW LIGHT off' : 'Turn SHOW LIGHT on', group: 'LX', keywords: 'show light beams on off', run: inDept('lx', slApi.toggle), top: true },
    ...TRUSS_KINDS.map(([id, label]) => ({ id: 'truss-' + id, label: 'Add truss: ' + label, group: 'LX', keywords: 'add truss', run: inDept('lx', () => lxApi.addTruss(id)) })),
    ...LOOK_PALETTES.map((pl) => ({ id: 'pal-' + pl.id, label: 'Make looks: ' + pl.name, group: 'LX', keywords: 'designed looks colour color palette', disabled: !fixtures.length, run: inDept('lx', () => { if (!show.on) slApi.toggle(); slApi.designLooks(pl.id); }) })),
    ...(show.looks || []).map((l) => ({ id: 'look-' + l.id, label: 'Look: ' + l.name, group: 'Looks', keywords: 'look cue recall', run: () => { if (!show.on) slApi.toggle(); slApi.recallLook(l.id); } })),
    { id: 'sndlib', label: 'Speaker library', group: 'SX', keywords: 'speaker sound library', run: inDept('sound', () => setDialog('sndlib')) },
    { id: 'music', label: 'Music for the show', group: 'SX', keywords: 'music song audio', run: inDept('sound', () => setDialog('music')) },
    { id: 'coverage', label: snd.showCoverage ? 'Hide sound coverage' : 'Show sound coverage', group: 'SX', keywords: 'coverage spl loud', run: inDept('sound', () => setSnd((sd) => ({ ...sd, showCoverage: !sd.showCoverage }))) },
    { id: 'ledlib', label: 'LED panel library', group: 'LED/Vid', keywords: 'led panel library', run: inDept('led', () => setDialog('ledlib')) },
    { id: 'addwall', label: 'Add an LED wall', group: 'LED/Vid', keywords: 'add led wall screen', disabled: !ledLib.length, run: inDept('led', () => ledApi.addWall()) },
    { id: 'testpattern', label: project.led.testPattern ? 'Hide LED test pattern' : 'Show LED test pattern', group: 'LED/Vid', keywords: 'test pattern resolution', run: inDept('led', ledApi.toggleTest) },
    { id: 'ledfront', label: 'LED front view', group: 'LED/Vid', keywords: 'front view led', run: inDept('led', () => setDialog('ledpreview')) },
    { id: 'cable', label: 'Draw a cable run', group: 'Utilities', keywords: 'cable power dmx run', run: inDept('util', startCable) },
    { id: 'export', label: 'Export (PDF / PNG)', group: 'Files', keywords: 'export pdf print png', run: () => { setPlacing(null); setDialog('export'); }, top: true },
    { id: 'savefile', label: 'Save the project as a file', group: 'Files', keywords: 'save file download share', run: saveProjectFile },
    { id: 'undo', label: 'Undo', group: 'Edit', keywords: 'undo back', disabled: !canUndo, run: undo },
    { id: 'redo', label: 'Redo', group: 'Edit', keywords: 'redo', disabled: !canRedo, run: redo },
    { id: 'shortcuts', label: 'Keyboard shortcuts', group: 'Help', keywords: 'keys help shortcuts', run: () => setAppDialog('shortcuts') },
    { id: 'projects', label: 'Back to projects', group: 'Files', keywords: 'projects home close', run: onClose },
  ];
  const fade = (project.view3d && project.view3d.fade) || {};
  const size = useNarrow(); // '' | 'tab' (iPad upright) | 'phone': the panels sit under the plan
  useEffect(() => { if (size === 'phone') setPanels((p) => (p.left && p.right ? { ...p, right: false } : p)); }, [size]);
  const looksOn = show.on && (show.looks || []).length > 0 && (presenting || (view === '3d' && (dept === 'lx' || dept === 'all')));
  const labVars = {
    '--safe-left': presenting ? '0px' : (panels.left ? '420px' : '96px'),
    '--safe-right': presenting ? '0px' : (panels.right ? '328px' : '16px'),
    '--safe-bottom': presenting ? (looksOn ? '104px' : '0px') : (looksOn ? '120px' : '56px'),
  };
  if (size && !presenting) {
    const open = libOpen || panels.left || panels.right;
    labVars['--safe-left'] = '96px'; labVars['--safe-right'] = '12px';
    labVars['--sheet'] = open ? (size === 'phone' ? '38vh' : '36vh') : '0px';
    labVars['--safe-bottom'] = `calc(var(--sheet) + ${(open ? 12 : 0) + (looksOn ? 120 : 56)}px)`;
  }

  return (
    <div className={'editor lab' + (size ? ' narrow ' + size : '') + (size && (libOpen || panels.left) && panels.right ? ' two-sheets' : '') + (LOW_END ? ' lab-solid' : '') + (presenting ? ' presenting' : '') + (view === '3d' ? ' in3d' : ' inplan')} style={labVars}>
      {presenting && <button className="lab-exit glass" onClick={() => setPresenting(false)}>✕ Exit present <kbd>Esc</kbd></button>}
      <header className="topbar">
        <div className="lab-brand glass">
          <Logo dialog={appDialog} setDialog={setAppDialog} />
          <button className="btn ghost" onClick={onClose} aria-label="Back to projects">←</button>
          <div className="title">{project.info.event}<span className="muted">{project.info.venue || 'Venue'} {project.info.revision ? ` · ${revText(project.info.revision)}` : ''}</span></div>
        </div>
        <CommandBar ref={cmdRef} actions={commands} parse={parseTyped} onSheet={() => setAppDialog('commands')} />
        <button className={'lab-overview glass' + (!venueOpen && dept === 'all' ? ' on' : '')} aria-pressed={!venueOpen && dept === 'all'} onClick={() => switchDept('all')} title="See everything together. View only: nothing moves here (1)">Overview</button>
        <div className="seg dept-seg glass" role="tablist" aria-label="Department">
          <button role="tab" aria-selected={venueOpen} className={venueOpen ? 'on' : ''} onClick={openVenue} title="Room, stage, seating and building items (V)">Venue</button>
          {['lx', 'sound', 'led', 'pixel', 'util'].map((id) => DEPARTMENTS.find((d) => d.id === id)).filter(Boolean).map((x) => (
            <button key={x.id} role="tab" aria-selected={!venueOpen && dept === x.id} className={!venueOpen && dept === x.id ? 'on' : ''} onClick={() => switchDept(x.id)} title={DEPT_TIPS[x.id]}>
              {x.id !== 'all' && <i style={{ background: x.color }} />}{x.label}<kbd className="dock-key">{DEPARTMENTS.findIndex((d) => d.id === x.id) + 1}</kbd>
            </button>
          ))}
          <span className="dock-sep" aria-hidden="true" />
          <button className={'dock-lib' + (libOpen ? ' on' : '')} aria-pressed={libOpen} onClick={() => setLibOpen((o) => !o)} title="Library: every item, search and drag onto the plan (L)"><span aria-hidden="true">＋</span>Add<kbd className="dock-key">L</kbd></button>
        </div>
        <div className="lab-right">
          <div className="seg view-seg glass" role="tablist" aria-label="2D, 3D or present">
            <button role="tab" aria-selected={view === '2d'} className={view === '2d' ? 'on' : ''} onClick={() => show3d(false)} title="Flat 2D plan (T)">2D</button>
            <button role="tab" aria-selected={view === '3d'} className={view === '3d' ? 'on' : ''} onClick={() => show3d(true)} title="3D view of the venue (T)">3D</button>
            <button role="tab" aria-selected={false} onClick={enterPresent} title="Full-screen show for clients (P)">Present</button>
          </div>
          <div className="lab-actions glass">
            <button className="btn" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo">↶</button>
            <button className="btn" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo">↷</button>
            <span className={'lab-saved ' + (save.state === 'saved' ? 'ok' : save.state === 'saving' ? 'muted' : 'bad')} role="status">{save.state === 'saved' ? '✓ Saved' : save.state === 'saving' ? 'Saving…' : 'Not saved'}</span>
            <button className="btn primary" onClick={() => { setPlacing(null); setDialog('export'); }}>Export</button>
          </div>
        </div>
      </header>

      {looksPdf && <PdfPreview blob={looksPdf.blob} titles={looksPdf.titles} fileName={`${safeName(project.info.event)}_SHOW_LIGHT_looks.pdf`} onSave={async () => { await saveFile(looksPdf.blob, `${safeName(project.info.event)}_SHOW_LIGHT_looks.pdf`); setLooksPdf(null); }} onClose={() => setLooksPdf(null)} />}
      <SaveBanner save={save} problem={problem} onDismiss={() => setProblem('')} onRetry={() => saver.flush()} onFile={saveProjectFile} onNewer={takeNewer} onCopy={keepAsCopy} onKeep={async () => { saver.touch(projectRef.current); await saver.flush({ force: true }); }} />
      <div className="toolbar glass" style={{ '--dept': d.color }}>
        <b className="lab-dept-name">{venueOpen ? 'VENUE' : d.label.toUpperCase()}</b>
        {dept === 'all' && !venueOpen && (musicShow.on
          ? <><button className="btn small primary" onClick={stopMusicShow}>■ Stop music show</button><span className="mono small">{mmss(musicShow.t)} / {mmss(musicShow.len)}</span><span className="muted small">{musicShow.label}</span></>
          : <button className="btn small" title={project.sound.music ? 'Play the song with SHOW LIGHT' : 'Add a song first: SX → ♫ Music'} onClick={() => (project.sound.music ? startMusicShow() : setDialog('music'))}>♫ Music show</button>)}
        {dept === 'all' && !venueOpen && fixtures.length > 0 && <button className={'btn small showlight-btn' + (show.on ? ' on' : '')} aria-pressed={show.on} onClick={slApi.toggle} title="Turn the show lights on or off">{show.on ? '● SHOW LIGHT on' : '○ SHOW LIGHT'}</button>}
        {show.on && !venueOpen && (dept === 'lx' || dept === 'all') && <label className="house-sel" title="House lights: the room's ceiling downlights (seen with SHOW LIGHT on)">House<select className="btn small" aria-label="House lights" value={(project.view3d && project.view3d.house) ?? 100} onChange={(e) => { const v = Number(e.target.value); change((p) => ({ ...p, view3d: { ...(p.view3d || {}), house: v } })); }}>{[100, 70, 50, 30, 0].map((v) => <option key={v} value={v}>{v ? v + '%' : 'Off'}</option>)}</select></label>}
        {dept === 'all' && !venueOpen && <button className="btn small" onClick={() => setVid({ step: 'ask' })} title="Turn the plan into a video: the camera flies through the room while the lights play, with your music or sound">🎬 Convert to video</button>}
        {dept === 'all' && !musicShow.on && <span className="muted">{venueOpen ? 'Room, stage, seating and building items.' : 'View only'}</span>}
        {dept === 'lx' && (
          <>
            <select className="btn small add-select" aria-label="Add truss" value="" onChange={(e) => { if (e.target.value) lxApi.addTruss(e.target.value); }}>
              <option value="">+ Truss ▾</option>
              {TRUSS_KINDS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
            <button className="btn small" onClick={() => setDialog('presets')} title="Ready-made rigs: flown truss, towers or floor only, with designed looks">Light presets</button>
            <button className="btn small" disabled={!lx.groups.length} title="Save this rig (trusses, lights, focus and colours) to use again" onClick={() => setDialog('savepreset')}>Save as preset</button>
            <span className="sep" />
            <label className="check"><input type="checkbox" checked={lx.showLabels} onChange={() => setLx((l) => ({ ...l, showLabels: !l.showLabels }))} />DMX labels</label>
            <div className="seg mini" role="group" aria-label="Fixture view">
              <button className={lx.view === 'symbol' ? 'on' : ''} onClick={() => setLx((l) => ({ ...l, view: 'symbol' }))}>Symbol</button>
              <button className={lx.view === 'photo' ? 'on' : ''} onClick={() => setLx((l) => ({ ...l, view: 'photo' }))}>Photo</button>
            </div>
            <span className="sep" />
            <button className="btn small" onClick={() => setDialog('library')} title="Your lights: models, modes, channels, weight and power">Fixture library</button>
            <button className="btn small primary" onClick={() => setDialog('patch')} title="Universe and address of every light, in one list">DMX patch</button>
            <span className="sep" />
            {tooHigh.length > 0 && <span className="warn-chip" title={tooHigh.map((t) => `${t.name}: trim ${t.trim ?? 6} m`).join('\n')}>⚠ {tooHigh.length} truss{tooHigh.length > 1 ? 'es' : ''} above the lowest point ({lowPoint} m)</span>}
            {clashes.length > 0 && <span className="warn-chip" title={clashes.map((c) => `${c.name}: ${c.what}`).join('\n')}>⚠ {clashes.length === 1 ? `${clashes[0].name} ${clashes[0].what}` : `${clashes.length} trusses hit the building`}</span>}
            <button className={'btn small showlight-btn' + (show.on ? ' on' : '')} aria-pressed={show.on} onClick={slApi.toggle}>{show.on ? '● SHOW LIGHT on' : '○ SHOW LIGHT'}</button>
            {show.on && <button className={'btn small' + (appSet.aimDots !== false ? ' on' : '')} aria-pressed={appSet.aimDots !== false} onClick={() => setSettings({ aimDots: appSet.aimDots === false })} title="Show or hide the aim balls (right-click a ball also hides them)">{appSet.aimDots !== false ? 'Aim balls on' : 'Aim balls off'}</button>}
          </>
        )}
        {dept === 'sound' && (
          <>
            <button className="btn small" onClick={() => setDialog('sndlib')}>Speaker library</button>
            <button className="btn small" onClick={() => setDialog('music')}>♫ Music{project.sound.music ? `: ${project.sound.music.name}` : ''}</button>
            <span className="sep" />
            <label className="check"><input type="checkbox" checked={snd.showCoverage} onChange={() => setSnd((sd) => ({ ...sd, showCoverage: !sd.showCoverage }))} />SHOW SOUND</label>
            {snd.showCoverage && <span className="legend"><i style={{ background: '#F04438' }} />loud<i style={{ background: '#FDB022' }} /><i style={{ background: '#12B76A' }} />quieter · estimate</span>}
          </>
        )}
        {dept === 'led' && (
          <>
            <button className="btn small" onClick={() => setDialog('ledlib')}>LED panel library</button>
            <span className="sep" />
            <span className="sep" />
            <label className="check"><input type="checkbox" checked={project.led.showLed} onChange={ledApi.toggleShow} />SHOW LED</label>
            <label className="check" title="Show a test pattern with each wall's resolution, in the 3D view and front views"><input type="checkbox" checked={!!project.led.testPattern} onChange={ledApi.toggleTest} />TEST PATTERN</label>
            <label className="btn small upload" title="The client's key visual: a picture or a video, shown on every LED wall and screen">{project.led.content || project.led.video ? 'Change key visual' : 'Key visual (picture / video)'}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,video/mp4,video/webm,video/quicktime" onChange={ledApi.uploadContent} /></label>
            <button className="btn small" onClick={() => setDialog('ledpreview')}>Front view</button>
          </>
        )}
        {dept === 'util' && (
          <>
            {placing?.type === 'util' && <><span className="hint">Tap the plan to place it</span><button className="btn small" onClick={() => setPlacing(null)}>Done</button></>}
            <span className="sep" />
            <select className="btn small add-select" aria-label="Cable type" value={cableType} onChange={(e) => setCableType(e.target.value)}>
              {CABLE_TYPES.map(([id, label]) => <option key={id} value={id}>{label} cable</option>)}
            </select>
            {cableDraft
              ? <><span className="hint">Click points for the cable · {cableLength(cableDraft)} m</span><button className="btn small primary" onClick={finishCable} disabled={cableDraft.length < 2}>Finish cable</button><button className="btn small" onClick={() => { setCableDraft(null); setPlacing(null); }}>Cancel</button></>
              : <button className="btn small" onClick={startCable}>Draw cable run</button>}
          </>
        )}
        <div className="grow" />
        <button className="btn small" onClick={() => (view === '3d' ? setCmd3d({ type: 'fit', n: Date.now() }) : setFitSignal((n) => n + 1))}>Fit to screen</button>
      </div>

      <div className="body">
        {libOpen ? <aside className="left glass lib-aside">
          <div className="panel-title side-head"><span>Library</span><button className="panel-x" onClick={() => { setLibOpen(false); setPlacing(null); }} aria-label="Close the library" title="Close (L)">✕</button></div>
          <LibraryPanel entries={catalog} favs={libFavs} toggleFav={toggleFav} recent={libRecent} onPick={libPick} onClose={() => setLibOpen(false)} placingKey={placing ? libKey : null} />
        </aside> : panels.left ? <aside className="left glass">
          <div className="panel-title side-head">
            <span>{venueOpen ? 'Venue' : dept === 'lx' && show.on ? 'SHOW LIGHT' : dept === 'all' ? 'Overview' : d.label}</span>
            {venueOpen && <button className="btn small ghost" onClick={() => setVenueOpen(false)} aria-label="Close venue settings">Done</button>}
            <button className="panel-x" onClick={() => togglePanel('left')} aria-label="Hide left panel" title="Hide panel">❮</button>
          </div>
          {deptTab && dept === 'lx' && show.on && <ShowLightPanel show={show} move={slMove} lookPlay={lookPlay} setLookPlay={setLookPlay} target={{ count: slTargets.keys.length, label: slTargets.label }} current={slCurrent} api={slApi} playing={playing} setPlaying={setPlaying} />}
          {deptTab && dept === 'lx' && !show.on && <LxPanel project={project} library={library} fixtures={fixtures} groupsApi={groupsApi} openLibrary={() => setDialog('library')} openPatch={() => setDialog('patch')} selTruss={selTruss} heavy={heavy} onTruss={(id) => setSel({ kind: 'truss', id })} clashCount={patch.clash.size} />}
          {deptTab && dept === 'sound' && <SoundPanel project={project} library={soundLib} delays={delays} placing={placing} setPlacing={(pl) => { setPlacing(pl); setSel(null); setCableDraft(null); }} openLibrary={() => setDialog('sndlib')} onSelect={setSel} cableDraft={cableDraft} startCable={startCable} openItems={() => setLibOpen(true)} />}
          {deptTab && dept === 'pixel' && <PixelPanel pixel={pixel} pixApi={pixApi} selId={pixSel} onSelect={(id) => { setPixSel(id); setSel(null); }} quick={pixQuick} drawing={pixelDraft} startDraw={pixDraw.start} finishDraw={pixDraw.finish} cancelDraw={pixDraw.cancel} />}
          {deptTab && dept === 'led' && <LedPanel project={project} library={ledLib} ledApi={ledApi} videoHere={!!ledVideo} openLibrary={() => setDialog('ledlib')} openPreview={() => setDialog('ledpreview')} onSelect={setSel} placing={placing} setPlacing={(pl) => { setPlacing(pl); setSel(null); }} openItems={() => setLibOpen(true)} />}
          {venueOpen && <VenuePanel project={project} change={change} seating={seating} tablesApi={tablesApi} traceApi={traceApi} placing={placing?.type === 'item' ? placing.id : null} setPlacing={(t) => { setPlacing(t ? { type: 'item', id: t } : null); setSel(null); }} onSelect={(id) => setSel({ kind: 'item', id })} onLook={lookAtItem} openItems={() => setLibOpen(true)} />}
          {view === '3d' && venueOpen && <View3DPanel moving={modelMove} setMoving={(on) => { setModelMove(on); if (on) { setSel(null); setMulti([]); setPlacing(null); setCmd3d({ type: 'tool', name: 'move', n: Date.now() }); } }} project={project} change={change} tablesApi={tablesApi} seating={seating} modelInfo={modelInfo} />}
          {!venueOpen && dept === 'util' && <UtilPanel project={project} onSelect={setSel} setPlacing={(pl) => { setSel(null); setPlacing(pl); }} openItems={() => setLibOpen(true)} />}
          {!venueOpen && dept === 'all' && <Overview project={project} fixtures={fixtures} onDept={switchDept} onVenue={openVenue} change={change} />}
        </aside> : <button className="panel-tab left-tab" onClick={() => togglePanel('left')} aria-label="Show left panel" title="Show panel">❯</button>}

        <main className="center">
          {has3d && (
            <View3D active={view === '3d'} fade={fade} modelMove={modelMove && venueOpen && view === '3d' && !!(project.view3d && project.view3d.model) && !sel} ledVideo={ledVideo} onModelInfo={setModelInfo} project={project} fixtures={fixtures} seating={seating} soundLib={soundLib} ledLib={ledLib}
              sel={sel} multi={multi} onSelect={setSel} onMulti={(list) => { setSelOne(null); setMulti(list); }} onMove={onMove} onCommit={onCommit}
              onSet={onSet} numOpts={numOpts} onWalk={setWalk3d} groupFor={groupFor} onGroupStart={onGroupStart} onGroupMove={onGroupMove} onGroupEnd={onGroupEnd}
              onContext={(target, x, y) => openMenu(target, x, y, true)} canEdit={canEdit} pixelCtx={pixelCtx} onLibDrop={libDrop} dragType={DRAG_TYPE} placing3d={placing && PLACE_3D.includes(placing.type) ? placing : null} onPlace3d={place3d} pixelDraft={pixelDraft} pixSel={pixSel} editPixel={dept === 'pixel' && !venueOpen}
              onHelp={() => setAppDialog('shortcuts')}
              showUtil={dept === 'util' || (dept === 'all' && project.util.show !== false)}
              showLight={show.on && (dept === 'lx' || dept === 'all')} clock={clock} cmd={cmd3d} />
          )}
          {dept === 'all' && !venueOpen && !presenting && <OverviewDock sums={deptSummaries(project, { fixtures, soundLib, ledLib, pax: project.info.pax || 0 })} open={ovPop} setOpen={setOvPop} onGo={(id) => { setOvPop(null); if (id === 'venue') openVenue(); else switchDept(id); }} />}
          {placing && view === '3d' && <div className="lab-placing glass" role="status">{placing.type === 'aim' ? `Aiming ${placing.keys.length} light${placing.keys.length > 1 ? 's' : ''}: click where they should point` : placing.type === 'pixel' ? 'Drawing LED tape: click each corner · Enter to finish' : `Placing: ${libKey ? ((catalog.find((e) => e.key === libKey) || {}).label || 'item') : 'item'} · click where it goes`} · <kbd>Esc</kbd> to stop</div>}
          {smartMsg && !placing && !presenting && <div className="lab-placing lab-smart glass" role="status">{smartMsg.startsWith('⚠') ? smartMsg : `✓ ${smartMsg}`}</div>}
          {selDoor && view === '3d' && <div className="lab-door glass"><span>🚪 {selDoor.name || 'Door'}</span><button className="btn small primary" onClick={() => toggleDoor(selDoor.id)}>{selDoor.open ? 'Close door' : 'Open door'}</button></div>}
          <div className="pane2d" style={{ display: view === '3d' ? 'none' : 'block' }}>
          <PlotCanvas fade={fade}
            project={project} seating={seating} fixtures={fixtures} patch={patch} sel={sel} placing={placing}
            editVenue={venueOpen} editLx={dept === 'lx' && !venueOpen} dimVenue={dept !== 'all' && !venueOpen} dimLx={dept === 'sound' || dept === 'led'}
            editUtil={dept === 'util' && !venueOpen} showUtil={dept === 'util' || (dept === 'all' && project.util.show !== false)}
            soundLib={soundLib} delays={delays} editSound={dept === 'sound' && !venueOpen} dimSound={dept === 'lx' || dept === 'led' || showLightOn}
            ledLib={ledLib} editLed={dept === 'led' && !venueOpen} dimLed={dept === 'lx' || dept === 'sound' || showLightOn} showCoverage={snd.showCoverage && (dept === 'sound' || dept === 'all')} cableDraft={cableDraft}
            fitSignal={fitSignal} zoomSignal={zoomSignal} traceDraft={traceDraft} onPlace={place} onSelect={setSel} onMove={onMove} onCommit={onCommit} onCursor={setCursor}
            multi={multi} onMulti={(list) => { setSelOne(null); setMulti(list); }} onGroupStart={onGroupStart} onGroupMove={onGroupMove} onGroupEnd={onGroupEnd}
            showLight={showLightOn || (dept === 'all' && (musicShow.on || show.on))} clock={clock} frozen={view === '3d'}
            onContext={(target, x, y) => openMenu(target, x, y, false)}
            onLibDrop={libDrop} dragType={DRAG_TYPE} canEditItem={(it) => canEdit({ kind: 'item', id: it.id })} pixelCtx={pixelCtx} pixelDraft={pixelDraft} pixSel={pixSel} editPixel={dept === 'pixel' && !venueOpen} onPixSel={(id) => setPixSel(id)} selectAll={false} onEditAddr={(key, x, y) => { setSel({ kind: 'fixture', id: key }); setAddrEdit({ key, x, y }); }}
          />
          </div>
          {menu && (
            <PlotMenu
              menu={menu}
              group={groupFor(menu.target)}
              selCount={multi.length > 1 ? multi.length : 1}
              nums={numbersOf(project, menu.target, numOpts)}
              onClose={() => setMenu(null)}
              actions={{
                tool: (name) => setCmd3d({ type: 'tool', name, n: Date.now() }),
                rotate90: () => rotate90(menu.target),
                duplicate: () => duplicateTarget(menu.target),
                aim: () => startAim(),
                group: () => makeGroup(multi),
                ungroup: (gid) => ungroup(gid),
                rename: (gid, name) => renameGroup(gid, name),
                arrange: () => { const g = groupFor(menu.target); if (g) { setSelOne(null); setMulti(g.members); } setArrangeFlash(Date.now()); },
                only: () => setSel(menu.target),
                dmx: () => { setSel({ kind: 'fixture', id: menu.target.id }); setAddrEdit({ key: menu.target.id, x: menu.x, y: menu.y }); },
                remove: () => deleteSelected(),
              }}
              isFixture={menu.target.kind === 'fixture'}
            />
          )}
          {addrEdit && (() => {
            const f = fixtures.find((z) => z.key === addrEdit.key);
            const r = f && patch.res[f.key];
            if (!f) return null;
            return <AddrPopup key={addrEdit.key} f={f} r={r} clash={patch.clash.has(f.key)} pos={addrEdit} onSave={(u, a) => { lxApi.setAddr(f.key, { u, a }); setAddrEdit(null); }} onAuto={() => { lxApi.clearAddr(f.key); setAddrEdit(null); }} onClose={() => setAddrEdit(null)} />;
          })()}
        </main>

        {panels.right ? <aside className="right glass">
          <div className="panel-title side-head"><span>{multi.length > 1 ? 'Selection' : sel ? 'Properties' : 'Project'}</span><button className="panel-x" onClick={() => togglePanel('right')} aria-label="Hide right panel" title="Hide panel">❯</button></div>
          {multi.length > 1 ? <MultiPanel multi={multi} onDelete={deleteMany} onClear={() => setMulti([])} onArrange={arrangeSelected} group={selectedGroup} onGroup={() => makeGroup(multi)} onUngroup={ungroup} onRename={renameGroup} onAim={startAim} flash={arrangeFlash} project={project} editApi={multiEditApi} /> : <PropsPanel project={project} change={change} sel={sel} onSelect={setSel} seating={seating} fixtures={fixtures} patch={patch} lxApi={lxApi} soundLib={soundLib} delays={delays} soundApi={soundApi} ledLib={ledLib} ledApi={ledApi} ledVideo={ledVideo} onSet={onSet} numOpts={numOpts} duplicate={duplicateTarget} tablesApi={tablesApi} />}
        </aside> : <button className="panel-tab right-tab" onClick={() => togglePanel('right')} aria-label="Show right panel" title="Show panel">❮</button>}
      </div>

      <TipLayer />
      {vid && <ClientVideo vid={vid} looks={(show.looks || []).length} hasLights={fixtures.length > 0} song={project.sound.music || null} onStart={recordVideo} onStop={() => setCmd3d({ type: 'stopRecord', n: Date.now() })} onClose={() => setVid(null)} />}
      {looksOn && <LooksBar looks={show.looks} current={show.current} onRecall={slApi.recallLook} lookPlay={lookPlay} setLookPlay={setLookPlay} presenting={presenting} />}
      <footer className="status glass">
        <span>X {cursor ? cursor.x.toFixed(2) : '—'} m</span>
        <span>Y {cursor ? cursor.y.toFixed(2) : '—'} m</span>
        <span>Grid 1 m</span>
        {placing?.type === 'item' && <span className="hint">Placing: {itemType(placing.id).label} (Esc to stop)</span>}
        {placing?.type === 'tv' && <span className="hint">Placing: TV / monitor (Esc to stop)</span>}
        {placing && placing.type === 'aim' && <span className="hint">Click where the lights should point (Esc to stop)</span>}
        {placing && ['fixture', 'ledwall'].includes(placing.type) && <span className="hint">Tap the plan to place it (Esc to stop)</span>}
        {placing?.type === 'sound' && <span className="hint">Placing: {placing.kind === 'speaker' ? soundLib.find((l) => l.id === placing.libId)?.model : SOUND_KINDS.find((k) => k.id === placing.kind)?.label} (Esc to stop)</span>}
        <div className="grow" />
        <span>LX {fixtures.length} fixtures{unplaced ? ` (${unplaced} not on plot)` : ''}</span>
        <span>Sound {snd.items.length} items</span>
        <span>LED {project.led.walls.length} walls · {project.led.screens.length} screens</span>
        <span className={patch.clash.size ? 'error' : ''}>{patch.clash.size ? `⚠ ${patch.clash.size} DMX clashes` : 'DMX ok'}</span>
      </footer>

      {dialog === 'library' && <LibraryDialog library={library} update={updateLibrary} onAddToShow={(l) => { groupsApi.add(l); setDialog(null); setDept('lx'); setTab('dept'); }} onClose={() => setDialog(null)} />}
      {dialog === 'sndlib' && <LibraryDialog kind="sound" library={soundLib} update={updateSoundLib} onAddToShow={(l) => { setDialog(null); setDept('sound'); setTab('dept'); setSel(null); setPlacing({ type: 'sound', kind: 'speaker', libId: l.id }); updateSoundLib((lib) => lib.map((x) => (x.id === l.id ? { ...x, lastUsed: Date.now() } : x))); }} onClose={() => setDialog(null)} />}
      {dialog === 'ledlib' && <LibraryDialog kind="led" library={ledLib} update={updateLedLib} onAddToShow={(l) => { setDialog(null); setDept('led'); setTab('dept'); ledApi.addWall(l.id); updateLedLib((lib) => lib.map((x) => (x.id === l.id ? { ...x, lastUsed: Date.now() } : x))); }} onClose={() => setDialog(null)} />}
      {dialog === 'savepreset' && <SavePresetDialog defaultMount={guessMount(lx.trusses)} lights={lx.groups.reduce((a, g) => a + g.qty, 0)} onSave={(meta) => snapshotRig(lx, project.venue, meta)} onClose={() => setDialog(null)} />}
      {dialog === 'presets' && <SafeBox what="The light presets" onClose={() => setDialog(null)}><PresetsDialog venue={project.venue} stageH={Number((project.view3d && project.view3d.stageH) ?? 1)} library={library} hasRig={lx.groups.length > 0} onApply={applyPreset} onClose={() => setDialog(null)} /></SafeBox>}
      {dialog === 'export' && <ExportDialog data={{ project, seating, fixtures, patch, soundLib, delays, ledLib }} dept={dept} change={change} commit={commit} onClose={() => setDialog(null)} />}
      {dialog === 'music' && <MusicDialog project={project} change={change} looks={show.looks || []} onClose={() => setDialog(null)} />}
      {dialog === 'ledpreview' && <LedPreviewDialog project={project} library={ledLib} video={ledVideo} onClose={() => setDialog(null)} />}
      {dialog === 'patch' && <PatchDialog fixtures={fixtures} patch={patch} setAddr={lxApi.setAddr} autoAll={lxApi.autoAll} onClose={() => setDialog(null)} />}
    </div>
  );
}

const KIND_NAMES = { item: ['venue item', 'venue items'], truss: ['truss', 'trusses'], fixture: ['light', 'lights'], sitem: ['sound item', 'sound items'], cable: ['cable run', 'cable runs'], wall: ['LED wall', 'LED walls'], screen: ['screen', 'screens'] };
function MultiPanel({ multi, onDelete, onClear, onArrange, group, onGroup, onUngroup, onRename, onAim, flash, project, editApi }) {
  const arrangeRef = useRef(null);
  useEffect(() => { if (flash && arrangeRef.current) arrangeRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [flash]);
  const counts = {};
  multi.forEach((m) => { counts[m.kind] = (counts[m.kind] || 0) + 1; });
  const [dir, setDir] = useState('h');
  const [gap, setGap] = useState(1.5);
  const [order, setOrder] = useState('keep');
  return (
    <div className="panel-body">
      <p className="multi-count"><b>{multi.length}</b> selected</p>
      <ul className="multi-list">{Object.entries(counts).map(([k, n]) => <li key={k}>{n} {(KIND_NAMES[k] || [k, k])[n === 1 ? 0 : 1]}</li>)}</ul>
      {group ? (
        <div className="grp-box">
          <label>Group name<input aria-label="Group name" key={group.id + group.name} defaultValue={group.name} onBlur={(e) => onRename(group.id, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>
          <p className="hint small">🔗 Grouped: they always move together. Alt+click picks one light.</p>
          <button className="btn small" onClick={() => onUngroup(group.id)}>Ungroup (Ctrl+Shift+G)</button>
        </div>
      ) : ((counts.fixture || 0) + (counts.truss || 0) >= 2 && <button className="btn small grp-make" onClick={onGroup}>🔗 Group these (Ctrl+G)</button>)}
      {(counts.fixture || 0) >= 2 && <button className="btn small primary" onClick={onAim}>✚ Aim them all at one spot (A)</button>}
      {(counts.fixture || 0) >= 2 && (
        <div className={'arrange' + (flash && Date.now() - flash < 2500 ? ' flash' : '')} ref={arrangeRef}>
          <h4>Arrange lights</h4>
          <div className="seg arrange-seg" role="group" aria-label="Direction">
            <button className={dir === 'h' ? 'on' : ''} onClick={() => setDir('h')}>Row ↔</button>
            <button className={dir === 'v' ? 'on' : ''} onClick={() => setDir('v')}>Column ↕</button>
          </div>
          <label className="arrange-gap">Gap between lights (m)
            <NumInput aria-label="Gap between lights" min="0.1" max="20" step="0.1" presets={[0.5, 0.75, 1, 1.2, 1.5, 2, 2.5, 3]} value={gap} onChange={(e) => setGap(Number(e.target.value))} />
          </label>
          <div className="seg arrange-seg" role="group" aria-label="Order">
            <button className={order === 'keep' ? 'on' : ''} onClick={() => setOrder('keep')}>Keep order</button>
            <button className={order === 'alternate' ? 'on' : ''} onClick={() => setOrder('alternate')}>Alternate types</button>
            <button className={order === 'group' ? 'on' : ''} onClick={() => setOrder('group')}>Group by type</button>
          </div>
          <button className="btn primary" onClick={() => onArrange({ dir, gap, order })}>Arrange {counts.fixture} lights</button>
          <p className="hint small">Starts from the {dir === 'h' ? 'left-most' : 'top-most'} light and keeps its line. "Alternate types" mixes them, e.g. Beam, Wash, Beam, Wash.</p>
        </div>
      )}
      {editApi && <MultiEdit project={project} multi={multi} api={editApi} />}
      <p className="hint small">Drag any selected item to move them all together. Arrow keys nudge 0.1 m (Shift = 1 m). Ctrl+A selects everything in this department.</p>
      <div className="row-actions">
        <button className="btn small" onClick={onClear}>Clear selection</button>
        <button className="btn small danger" onClick={onDelete}>Delete {multi.length}</button>
      </div>
    </div>
  );
}

// Small box on the plot to set one light's universe / address (double-click the light).
function AddrPopup({ f, r, clash, pos, onSave, onAuto, onClose }) {
  const [u, setUs] = useState(r ? r.u : 1);
  const [a, setAs] = useState(r ? r.a : 1);
  const vals = useRef({ u: r ? r.u : 1, a: r ? r.a : 1 }); // latest typed values (Enter saves them straight away)
  const setU = (n) => { vals.current.u = n; setUs(n); };
  const setA = (n) => { vals.current.a = n; setAs(n); };
  const end = Number(a) + f.ch - 1;
  const left = Math.min(window.innerWidth - 250, Math.max(8, pos.x + 12));
  const top = Math.min(window.innerHeight - 220, Math.max(8, pos.y + 12));
  return (
    <div className="addr-pop" style={{ left, top }} role="dialog" aria-label={`DMX address for ${f.name}`} onKeyDown={(e) => { if (e.key === 'Enter') setTimeout(() => onSave(Number(vals.current.u), Number(vals.current.a)), 0); if (e.key === 'Escape') onClose(); }}>
      <div className="addr-pop-head"><b>{f.name}</b><span className="muted small">{f.model} · {f.ch} ch</span></div>
      <div className="addr-pop-row">
        <label>Universe<NumInput min="1" max="64" presets={[1, 2, 3, 4, 5, 6, 7, 8]} value={u} onChange={(e) => setU(Number(e.target.value))} autoFocus /></label>
        <label>Address<NumInput min="1" max={513 - f.ch} presets={[1, 101, 201, 301, 401].filter((n) => n <= 513 - f.ch)} value={a} onChange={(e) => setA(Number(e.target.value))} /></label>
      </div>
      <p className={'small ' + (clash ? 'error' : 'muted')}>Uses {String(a).padStart(3, '0')}–{String(end).padStart(3, '0')}{clash ? ' · ⚠ clashes now' : ''}</p>
      <div className="addr-pop-actions">
        <button className="btn small ghost" onClick={onAuto} title="Let the app choose">Auto</button>
        <div className="grow" />
        <button className="btn small" onClick={onClose}>Cancel</button>
        <button className="btn small primary" onClick={() => onSave(Number(u), Number(a))}>Save</button>
      </div>
    </div>
  );
}

// Right-click / long-press menu on anything on the plot (2D and 3D).
const KIND_LABEL = { fixture: 'light', truss: 'truss', item: 'item', sitem: 'sound item', wall: 'LED wall', screen: 'screen', table: 'table', stage: 'stage' };
function PlotMenu({ menu, group, selCount, isFixture, nums, actions, onClose }) {
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(group ? group.name : '');
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    const t = setTimeout(() => document.addEventListener('pointerdown', close, true), 0);
    return () => { clearTimeout(t); document.removeEventListener('pointerdown', close, true); };
  }, [onClose]);
  const kind = menu.target.kind;
  const lxKind = kind === 'fixture' || kind === 'truss';
  const single = selCount < 2 || !!group;
  const left = Math.min(window.innerWidth - 240, menu.x + 4), top = Math.min(window.innerHeight - 380, menu.y + 4);
  const run = (fn) => () => { fn(); onClose(); };
  const n = nums || {};
  const tools = [['move', 'Move', n.x !== undefined], ['rotate', 'Rotate', n.rot !== undefined], ['height', 'Height', n.elev !== undefined], ['scale', 'Scale', n.w !== undefined || n.d !== undefined || n.tall !== undefined]];
  return (
    <div className="ctx-menu" ref={ref} style={{ left, top }} role="menu" aria-label={`${KIND_LABEL[kind] || 'Item'} menu`}>
      {group && <div className="ctx-title">🔗 {group.name} · {group.members.length}</div>}
      {renaming ? (
        <div className="ctx-rename">
          <input autoFocus aria-label="New group name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { actions.rename(group.id, name); onClose(); } if (e.key === 'Escape') onClose(); }} />
          <button className="btn small primary" onClick={run(() => actions.rename(group.id, name))}>OK</button>
        </div>
      ) : (
        <>
          {isFixture && <button role="menuitem" onClick={run(actions.aim)}>✚ Aim at a spot…<kbd>A</kbd></button>}
          {menu.in3d && single && !group && (
            <div className="ctx-tools" role="group" aria-label="3D tools">
              {tools.filter((t) => t[2]).map(([id, label]) => <button key={id} role="menuitem" onClick={run(() => actions.tool(id))}>{label}</button>)}
            </div>
          )}
          {lxKind && !group && <button role="menuitem" disabled={selCount < 2} onClick={run(actions.group)}>🔗 Group selected<span>Ctrl+G</span></button>}
          {group && <button role="menuitem" onClick={run(() => actions.ungroup(group.id))}>Ungroup<span>Ctrl+Shift+G</span></button>}
          {group && <button role="menuitem" onClick={() => setRenaming(true)}>Rename group…</button>}
          {lxKind && <button role="menuitem" disabled={!group && selCount < 2} onClick={run(actions.arrange)}>Arrange in row / column…</button>}
          {lxKind && <hr />}
          {group && <button role="menuitem" onClick={run(actions.only)}>Select only this {isFixture ? 'light' : 'truss'}<span>Alt+click</span></button>}
          {isFixture && <button role="menuitem" onClick={run(actions.dmx)}>Set DMX address…<span>Double-click</span></button>}
          {single && !group && n.rot !== undefined && <button role="menuitem" onClick={run(actions.rotate90)}>Rotate 90°</button>}
          {single && !group && CAN_DUPLICATE.includes(kind) && <button role="menuitem" onClick={run(actions.duplicate)}>Duplicate<span>Ctrl+D</span></button>}
          {kind !== 'stage' && <button role="menuitem" className="danger" onClick={run(actions.remove)}>Delete{selCount > 1 ? ` ${selCount}` : ''}<span>Del</span></button>}
        </>
      )}
    </div>
  );
}

// Left panel in the All view: a short overview instead of the venue settings.
function Overview({ project, fixtures, onDept, onVenue, change }) {
  const v = project.venue;
  const fade = (project.view3d && project.view3d.fade) || {};
  const setFade = (id, k) => change((p) => ({ ...p, view3d: { ...(p.view3d || {}), fade: id ? { ...((p.view3d || {}).fade || {}), [id]: k } : {} } }), false);
  const rows = [
    ['lx', 'Lighting', `${fixtures.length} fixtures · ${project.lx.trusses.length} trusses`],
    ['sound', 'Sound', `${project.sound.items.length} items`],
    ['led', 'LED / Video', `${project.led.walls.length} walls · ${project.led.screens.length} screens`],
    ['util', 'Utilities', `${(project.util.items || []).length} items · ${project.sound.cables.length} cable runs`],
  ];
  return (
    <div className="panel-body overview">
      <p className="muted small">Room {v.width} × {v.length} m{project.info.pax ? ` · ${project.info.pax} pax` : ''}</p>
      {rows.map(([id, label, txt]) => (
        <button key={id} className="ov-row" onClick={() => onDept(id)}>
          <b>{label}</b><span className="muted small">{txt}</span><span className="ov-go">›</span>
        </button>
      ))}
      <label className="check small"><input type="checkbox" checked={project.util.show !== false} onChange={(e) => change((p) => ({ ...p, util: { ...p.util, show: e.target.checked } }))} /> Show Utilities on the Overview plan</label>
      <div className="section-title">OPACITY</div>
      {OV_DEPTS.map(([id, label]) => { const k = Math.round(Number(fade[id] ?? 1) * 100); return (
        <label key={id} className="fade-row"><span>{label}</span><Range min="0" max="100" step="5" aria-label={`${label} opacity`} value={k} onChange={(e) => setFade(id, Number(e.target.value) / 100)} /><b>{k ? `${k}%` : 'Off'}</b></label>); })}
      {Object.values(fade).some((k) => k < 1) && <button className="linkbtn" onClick={() => setFade(null)}>Show everything at 100%</button>}
      <button className="btn small" onClick={onVenue}>Edit venue (room, stage, seating)</button>
    </div>
  );
}

// Overview: a clean row of departments at the bottom centre; tap one for its summary (everything counted automatically).
const OV_DEPTS = [['lx', 'Lighting', '#4D8DFF'], ['sound', 'Sound', '#12B76A'], ['led', 'LED / Video', '#9E77ED'], ['pixel', 'Pixel', '#E5348A'], ['util', 'Utilities', '#FD853A'], ['venue', 'Venue', '#2ED3B7']];
function OverviewDock({ sums, open, setOpen, onGo }) {
  const cur = OV_DEPTS.find(([id]) => id === open);
  return (
    <div className="ov-dock-wrap">
      {cur && (
        <div className="ov-pop glass" role="dialog" aria-label={`${cur[1]} summary`}>
          <div className="ov-pop-head"><b style={{ color: cur[2] }}>{cur[1]}</b><span>{sums[cur[0]].count} {sums[cur[0]].unit}</span><button className="panel-x" onClick={() => setOpen(null)} aria-label="Close">✕</button></div>
          {sums[cur[0]].rows.length ? <table><tbody>{sums[cur[0]].rows.map(([k, v], i) => <tr key={i}><td>{k}</td><td>{v}</td></tr>)}</tbody></table> : <p className="muted small">Nothing here yet.</p>}
          <button className="btn small" onClick={() => onGo(cur[0])}>Open {cur[1]} →</button>
        </div>
      )}
      <div className="ov-dock glass" role="toolbar" aria-label="Department summaries">
        {OV_DEPTS.map(([id, label, col]) => (
          <button key={id} className={open === id ? 'on' : ''} aria-pressed={open === id} onClick={() => setOpen(open === id ? null : id)} title={`${label}: tap for the summary`}>
            <i style={{ background: col }} /><span>{label}</span><b>{sums[id].count}</b>
          </button>
        ))}
      </div>
    </div>
  );
}

// Convert to video: pick a length and a sound; it flies through the room while the lights play, then saves the video.
function ClientVideo({ vid, looks, hasLights, song, onStart, onStop, onClose }) {
  const songLen = song ? Math.round(((song.end || song.dur || 0) - (song.start || 0))) : 0;
  const [secs, setSecs] = useState(30);
  const [playLooks, setPlayLooks] = useState(true);
  const [sound, setSound] = useState(song ? 'song' : 'none');
  const [file, setFile] = useState(null);
  const fileRef = useRef(null);
  const lens = [20, 30, 45, 60];
  if (vid.step === 'rec') return (
    <div className="vid-rec glass" role="status" aria-live="polite">
      <span className="vid-dot" />Making the video… {Math.round((vid.u || 0) * 100)}%
      <div className="vid-bar"><i style={{ width: `${Math.round((vid.u || 0) * 100)}%` }} /></div>
      <button className="btn small" onClick={onStop}>Stop</button>
    </div>
  );
  const ready = sound !== 'file' || !!file;
  const go = () => onStart(secs, playLooks, sound === 'song' ? { kind: 'song' } : sound === 'file' && file ? { kind: 'file', file } : null);
  return (
    <Backdrop onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog small" role="dialog" aria-label="Convert to video">
        <h2>🎬 Convert to video</h2>
        {vid.step === 'ask' && <>
          <p className="muted">The camera flies over the room, down to the audience, round the stage and out to the show view{hasLights ? ', with SHOW LIGHT on' : ''}. You get a 1920 × 1080 video.</p>
          <div className="field"><span>Sound</span>
            <div className="seg vid-sound" role="group" aria-label="Sound in the video">
              <button className={sound === 'none' ? 'on' : ''} onClick={() => setSound('none')}>No sound</button>
              {song && <button className={sound === 'song' ? 'on' : ''} onClick={() => setSound('song')} title="The song from SX → ♫ Music">♫ Project song</button>}
              <button className={sound === 'file' ? 'on' : ''} onClick={() => { setSound('file'); if (!file && fileRef.current) fileRef.current.click(); }}>Music / sound file…</button>
            </div>
          </div>
          <input ref={fileRef} type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg" hidden aria-label="Sound file for the video" onChange={(e) => { const f = e.target.files && e.target.files[0]; if (f) { setFile(f); setSound('file'); } e.target.value = ''; }} />
          {sound === 'song' && song && <p className="hint small">♫ {song.name}{song.cues && song.cues.length ? ' · the lights follow the song' : ''}.</p>}
          {sound === 'file' && <p className="hint small">{file ? <>♫ {file.name} <button className="link-btn" onClick={() => fileRef.current && fileRef.current.click()}>Change</button></> : 'Pick a music or sound file (MP3, WAV, M4A).'}</p>}
          <div className="field"><span>Length</span><div className="seg">
            {lens.map((n) => <button key={n} className={secs === n ? 'on' : ''} onClick={() => setSecs(n)}>{n} s</button>)}
            {sound === 'song' && songLen > 0 && !lens.includes(songLen) && <button className={secs === songLen ? 'on' : ''} onClick={() => setSecs(songLen)} title="As long as the song">Whole song {Math.floor(songLen / 60)}:{String(songLen % 60).padStart(2, '0')}</button>}
          </div></div>
          {looks > 0 && !(sound === 'song' && song && song.cues && song.cues.length) && <label className="check"><input type="checkbox" checked={playLooks} onChange={(e) => setPlayLooks(e.target.checked)} /> Play the {looks} looks one after another</label>}
          <p className="hint small">Keep this window in front while it records ({secs} s).{sound !== 'none' ? ' You will hear the sound while it records.' : ''}</p>
          <div className="row-actions"><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!ready} onClick={go}>Make video</button></div>
        </>}
        {vid.step === 'done' && <>
          {vid.err ? <p className="error">{vid.err}</p> : <p>Your video is ready: <b>{vid.name}</b> ({(vid.size / 1e6).toFixed(1)} MB).{vid.ext === 'webm' && ' This browser makes WebM; WhatsApp plays MP4 best, so record in Safari or convert it if WhatsApp refuses it.'}</p>}
          <div className="row-actions"><button className="btn" onClick={onClose}>Close</button>{vid.blob && <button className="btn primary" onClick={async () => { try { await saveFile(vid.blob, vid.name); } catch { /* closed the save box */ } }}>Save video</button>}</div>
        </>}
      </div>
    </Backdrop>
  );
}
