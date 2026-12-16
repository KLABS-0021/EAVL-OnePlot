// The OnePlot logo. Click it for the app menu: Settings, Keyboard shortcuts, About.
import { useState } from 'react';
import { AppMenu, OnePlotMark } from './AppMenu.jsx';

export default function Logo({ dialog, setDialog }) {
  const [own, setOwn] = useState(null);
  const open = setDialog ? dialog : own;
  const setOpen = setDialog || setOwn;
  return (
    <AppMenu open={open} setOpen={setOpen}>
      <span className="logo"><OnePlotMark /><span>OnePlot</span></span>
    </AppMenu>
  );
}
