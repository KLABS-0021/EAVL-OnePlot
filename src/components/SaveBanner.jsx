// Shown only when something is not saved: says what happened and what to do about it.
export default function SaveBanner({ save, problem, onDismiss, onRetry, onFile, onNewer, onCopy, onKeep }) {
  const file = <button className="btn small" onClick={onFile}>Save as a file</button>;
  let text = null, act = null;
  if (save.state === 'conflict' && save.kind === 'deleted') { text = 'This project was deleted in another tab.'; act = <><button className="btn small primary" onClick={onKeep}>Keep it</button>{file}</>; }
  else if (save.state === 'conflict') { text = 'This project was changed in another tab, so your last changes here are not saved.'; act = <><button className="btn small primary" onClick={onCopy}>Keep mine as a copy</button><button className="btn small" onClick={onNewer}>Use the other one</button></>; }
  else if (save.state === 'error') { text = save.full ? 'Not saved: this device is out of space.' : 'Not saved. OnePlot will keep trying.'; act = <><button className="btn small primary" onClick={onRetry}>Try again</button>{file}</>; }
  else if (save.state === 'memory') { text = 'This browser blocks saving. Your work is lost when you close the page.'; act = file; }
  else if (problem) { text = problem; act = <button className="btn small" onClick={onDismiss}>OK</button>; }
  if (!text) return null;
  return <div className="save-banner" role="alert"><span>{text}</span>{act}</div>;
}
