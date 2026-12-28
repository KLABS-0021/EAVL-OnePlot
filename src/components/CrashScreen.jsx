// If something goes wrong while drawing the app, show a clear screen instead of a blank page.
import { Component } from 'react';
import Backdrop from './Backdrop.jsx';

class Catch extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { if (this.props.onCrash) this.props.onCrash(err); }
  render() { return this.state.err ? this.props.show(this.state.err, () => this.setState({ err: null })) : this.props.children; }
}

/** The whole app, or an open project. */
export default function CrashGuard({ children, onCrash, onHome, onFile }) {
  return (
    <Catch onCrash={onCrash} show={(err, again) => (
      <main className="crash" role="alert">
        <h1>Something went wrong</h1>
        <p>{onHome ? 'This project could not be shown. It is still saved on this device.' : 'OnePlot could not start properly. Your projects are still saved on this device.'}</p>
        <div className="crash-actions">
          {onHome && <button className="btn primary" onClick={onHome}>Back to projects</button>}
          <button className={'btn' + (onHome ? '' : ' primary')} onClick={() => (onHome ? again() : window.location.reload())}>Try again</button>
          {onFile && <button className="btn" onClick={onFile}>Save it as a file</button>}
        </div>
        <details><summary>Details for whoever fixes it</summary><code>{String((err && err.message) || err)}</code></details>
      </main>
    )}>{children}</Catch>
  );
}

/** One window inside the app: if it fails, only that window closes. */
export function SafeBox({ children, what = 'This window', onClose }) {
  return (
    <Catch show={(err) => (
      <Backdrop onMouseDown={onClose}>
        <div className="dialog small" role="alertdialog" onMouseDown={(e) => e.stopPropagation()}>
          <p>{what} could not be opened. Your project is fine.</p>
          <p className="muted small">{String((err && err.message) || err)}</p>
          <div className="dialog-actions"><button className="btn primary" onClick={onClose}>Close</button></div>
        </div>
      </Backdrop>
    )}>{children}</Catch>
  );
}
