// Keeps the open project plus Undo / Redo history.
// change(fn)        → a normal edit (can be undone)
// change(fn, false) → a live edit while dragging (not saved in history yet)
// commit()          → after a drag ends: puts the pre-drag state into history once
import { useCallback, useRef, useState } from 'react';

const LIMIT = 100;

const same = (prev, next) => next;

/** tidy(before, after): runs after every edit to keep the plan true (see model/tidy.js). */
export function useHistory(initial, tidy = same) {
  const [state, setState] = useState(() => ({ past: [], present: typeof initial === 'function' ? initial() : initial, future: [] }));
  const dragStart = useRef(null);

  const change = useCallback((fn, record = true) => {
    setState((s) => {
      const next = tidy(s.present, typeof fn === 'function' ? fn(s.present) : fn);
      if (next === s.present) return s;
      if (!record) {
        if (!dragStart.current) dragStart.current = s.present;
        return { ...s, present: next };
      }
      return { past: [...s.past, s.present].slice(-LIMIT), present: next, future: [] };
    });
  }, [tidy]);

  const commit = useCallback(() => {
    const before = dragStart.current;
    dragStart.current = null;
    if (!before) return;
    setState((s) => (before === s.present ? s : { past: [...s.past, before].slice(-LIMIT), present: s.present, future: [] }));
  }, []);

  const undo = useCallback(() => setState((s) => (s.past.length ? { past: s.past.slice(0, -1), present: s.past[s.past.length - 1], future: [s.present, ...s.future] } : s)), []);
  const redo = useCallback(() => setState((s) => (s.future.length ? { past: [...s.past, s.present], present: s.future[0], future: s.future.slice(1) } : s)), []);
  const reset = useCallback((p) => { dragStart.current = null; setState({ past: [], present: p, future: [] }); }, []);

  return { project: state.present, change, commit, undo, redo, reset, canUndo: state.past.length > 0, canRedo: state.future.length > 0 };
}
