// SHOW LIGHT animation clock, kept outside React so only the views that draw beams update
// (not the whole editor 30 times a second).
import { useEffect, useState } from 'react';

export function createClock() {
  const subs = new Set();
  const c = {
    t: null,
    set(t) { c.t = t; subs.forEach((f) => f(t)); },
    sub(f) { subs.add(f); return () => subs.delete(f); },
  };
  return c;
}

export function useClock(clock, fallback = null) {
  const [t, setT] = useState(clock ? clock.t : fallback);
  useEffect(() => (clock ? clock.sub(setT) : undefined), [clock]);
  return clock ? t : fallback;
}
