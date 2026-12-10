// LED front views: one wall (panels + optional content), and the SHOW LED preview of every wall and TV.
import { wallSpec, tvWidth, tvHeight } from '../model/led.js';
import { TestPattern } from './LedIcon.jsx';

export function WallFront({ wall, library, showContent, content, maxW = 250, maxH = 150 }) {
  const s = wallSpec(wall, library);
  if (!s.ok || !s.widthM) return <div className="muted small">Choose a panel to see the wall.</div>;
  const k = Math.min(maxW / s.widthM, maxH / s.heightM);
  const W = s.widthM, H = s.heightM;
  const id = 'clip-' + wall.id;
  return (
    <svg width={W * k} height={H * k} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Front view of ${wall.name}`} style={{ display: 'block', background: '#111827' }}>
      <defs><clipPath id={id}><rect width={W} height={H} /></clipPath></defs>
      {showContent && (
        <g clipPath={`url(#${id})`}>
          {content ? <image href={content} x={0} y={0} width={W} height={H} preserveAspectRatio="xMidYMid slice" /> : <TestPattern w={W} h={H} />}
        </g>
      )}
      {s.cells.map((c, i) => (
        <rect key={i} x={c.x} y={c.y} width={c.w} height={c.h} fill={showContent ? 'none' : c.libId === wall.libId ? '#EDE9FE' : '#DDD6FE'} stroke={showContent ? 'rgba(0,0,0,.35)' : '#7A5AF8'} strokeWidth={Math.max(W, H) / 400} />
      ))}
    </svg>
  );
}

export function LedPreviewDialog({ project, library, onClose }) {
  const { walls, screens, content } = project.led;
  return (
    <div className="backdrop" onMouseDown={onClose}>
      <div className="dialog wide" role="dialog" aria-label="SHOW LED preview" onMouseDown={(e) => e.stopPropagation()}>
        <div className="dlg-head">
          <h2>SHOW LED · front view</h2>
          <span className="muted">{content ? 'Your uploaded image' : 'Test pattern'} on every wall and screen (each one sized to fit).</span>
          <div className="grow" />
          <button className="btn" onClick={onClose}>Close</button>
        </div>
        <div className="led-stage">
          {walls.length === 0 && screens.length === 0 && <div className="empty">No LED walls or screens yet.</div>}
          {walls.map((w) => {
            const s = wallSpec(w, library);
            return (
              <figure key={w.id} className="led-fig">
                <WallFront wall={w} library={library} showContent content={content} maxW={520} maxH={300} />
                <figcaption><b>{w.name}</b> · {s.widthM} × {s.heightM} m · {s.pxW} × {s.pxH} px</figcaption>
              </figure>
            );
          })}
          {screens.map((t) => {
            const W = tvWidth(t.size), H = tvHeight(t.size), k = 160 / W;
            return (
              <figure key={t.id} className="led-fig">
                <svg width={W * k} height={H * k} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', background: '#111827', border: '3px solid #1B2430', borderRadius: 4 }} role="img" aria-label={`${t.name} preview`}>
                  {content ? <image href={content} width={W} height={H} preserveAspectRatio="xMidYMid slice" /> : <TestPattern w={W} h={H} label={t.use} />}
                </svg>
                <figcaption><b>{t.name || 'Screen'}</b> · {t.size}" · {t.use}</figcaption>
              </figure>
            );
          })}
        </div>
      </div>
    </div>
  );
}
