// LED front views: one wall (panels + optional content), and the SHOW LED preview of every wall and TV.
import { wallSpec, tvWidth, tvHeight } from '../model/led.js';
import { TestPattern } from './LedIcon.jsx';
import { ledTestUrl } from '../model/ledPattern.js';
import Backdrop from './Backdrop.jsx';

export function WallFront({ wall, library, showContent, content, video = null, testPattern = false, maxW = 250, maxH = 150 }) {
  const s = wallSpec(wall, library);
  if (!s.ok || !s.widthM) return <div className="muted small">Choose a panel to see the wall.</div>;
  const k = Math.min(maxW / s.widthM, maxH / s.heightM);
  const W = s.widthM, H = s.heightM;
  const id = 'clip-' + wall.id;
  return (
    <svg width={W * k} height={H * k} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Front view of ${wall.name}`} style={{ display: 'block', background: '#111827' }}>
      <defs><clipPath id={id}><rect width={W} height={H} /></clipPath></defs>
      {testPattern ? (
        <image href={ledTestUrl(testOpts(wall, library, s))} x={0} y={0} width={W} height={H} preserveAspectRatio="none" />
      ) : showContent && (
        <g clipPath={`url(#${id})`}>
          {video ? <foreignObject x={0} y={0} width={W} height={H}><VideoFill src={video} /></foreignObject> : content ? <image href={content} x={0} y={0} width={W} height={H} preserveAspectRatio="xMidYMid slice" /> : <TestPattern w={W} h={H} />}
        </g>
      )}
      {!testPattern && s.cells.map((c, i) => (
        <rect key={i} x={c.x} y={c.y} width={c.w} height={c.h} fill={showContent || testPattern ? 'none' : c.libId === wall.libId ? '#EDE9FE' : '#DDD6FE'} stroke={showContent || testPattern ? 'rgba(0,0,0,.35)' : '#7A5AF8'} strokeWidth={Math.max(W, H) / 400} />
      ))}
    </svg>
  );
}

// the test pattern settings for one wall (name, resolution, size, panel size, pitch)
function testOpts(wall, library, s) {
  const lib = library.find((l) => l.id === wall.libId);
  return { name: wall.name, pxW: s.pxW, pxH: s.pxH, widthM: s.widthM, heightM: s.heightM, panelW: lib ? lib.panelW / 1000 : 0, panelH: lib ? lib.panelH / 1000 : 0, pitch: lib ? lib.pitch : 0 };
}
// A muted looping video filling its box (used inside the SVG front views)
function VideoFill({ src }) {
  return <video src={src} autoPlay muted loop playsInline style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />;
}

export function LedPreviewDialog({ project, library, video = null, onClose }) {
  const { walls, screens, content } = project.led;
  const test = !!project.led.testPattern, vid = project.led.video ? video : null;
  return (
    <Backdrop onMouseDown={onClose}>
      <div className="dialog wide" role="dialog" aria-label="SHOW LED preview" onMouseDown={(e) => e.stopPropagation()}>
        <div className="dlg-head">
          <h2>SHOW LED · front view</h2>
          <span className="muted">{test ? 'Test pattern with each wall\'s resolution' : vid ? `Your video (${project.led.video.name})` : content ? 'Your key visual' : 'Test pattern'} on every wall and screen (each one sized to fit).</span>
          <div className="grow" />
          <button className="btn" onClick={onClose}>Close</button>
        </div>
        <div className="led-stage">
          {walls.length === 0 && screens.length === 0 && <div className="empty">No LED walls or screens yet.</div>}
          {walls.map((w) => {
            const s = wallSpec(w, library);
            return (
              <figure key={w.id} className="led-fig">
                <WallFront wall={w} library={library} showContent content={content} video={vid} testPattern={test} maxW={520} maxH={300} />
                <figcaption><b>{w.name}</b> · {s.widthM} × {s.heightM} m · {s.pxW} × {s.pxH} px</figcaption>
              </figure>
            );
          })}
          {screens.map((t) => {
            const W = tvWidth(t.size), H = tvHeight(t.size), k = 160 / W;
            return (
              <figure key={t.id} className="led-fig">
                <svg width={W * k} height={H * k} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', background: '#111827', border: '3px solid #1B2430', borderRadius: 4 }} role="img" aria-label={`${t.name} preview`}>
                  {test ? <image href={ledTestUrl({ name: `${t.name || 'Screen'} · ${t.size}"`, pxW: 1920, pxH: 1080, widthM: W, heightM: H })} width={W} height={H} preserveAspectRatio="none" /> : vid ? <foreignObject width={W} height={H}><VideoFill src={vid} /></foreignObject> : content ? <image href={content} width={W} height={H} preserveAspectRatio="xMidYMid slice" /> : <TestPattern w={W} h={H} label={t.use} />}
                </svg>
                <figcaption><b>{t.name || 'Screen'}</b> · {t.size}" · {t.use}</figcaption>
              </figure>
            );
          })}
        </div>
      </div>
    </Backdrop>
  );
}
