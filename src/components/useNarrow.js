import { useEffect, useState } from 'react';

const read = () => (typeof window === 'undefined' ? '' : window.innerWidth <= 640 ? 'phone' : window.innerWidth <= 900 ? 'tab' : '');
/** '' on a wide screen, 'tab' for an iPad held upright, 'phone' for a phone. */
export function useNarrow() {
  const [size, setSize] = useState(read);
  useEffect(() => { const f = () => setSize(read()); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  return size;
}
