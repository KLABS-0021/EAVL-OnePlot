// OnePlot Lab: the looks along the bottom, like a timeline. Tap a look to show it, Play runs them in order.
export default function LooksBar({ looks, current, onRecall, lookPlay, setLookPlay, presenting }) {
  if (!looks || !looks.length) return null;
  return (
    <section className={'lab-looks glass' + (presenting ? ' presenting' : '')} aria-label="Looks">
      <button className={'lab-play' + (lookPlay.on ? ' on' : '')} aria-pressed={lookPlay.on} aria-label={lookPlay.on ? 'Stop playing the looks' : 'Play the looks in order'}
        onClick={() => setLookPlay((p) => ({ ...p, on: !p.on }))}>
        {lookPlay.on
          ? <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="2" y="2" width="10" height="10" rx="1.5" fill="currentColor" /></svg>
          : <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1.5l9 5.5-9 5.5z" fill="currentColor" /></svg>}
      </button>
      <div className="lab-look-track">
        {looks.map((l, i) => (
          <button key={l.id} className={'lab-look' + (l.id === current ? ' on' : '')} aria-pressed={l.id === current} onClick={() => onRecall(l.id)} title={`Show “${l.name}”`}>
            <small>{i + 1}</small><span>{l.name}</span>
          </button>
        ))}
      </div>
      {!presenting && (
        <label className="lab-look-sec">Each<select aria-label="Seconds per look when playing" value={lookPlay.sec} onChange={(e) => setLookPlay((p) => ({ ...p, sec: Number(e.target.value) }))}>
          {[3, 5, 8, 12, 20].map((s) => <option key={s} value={s}>{s} s</option>)}
        </select></label>
      )}
    </section>
  );
}
