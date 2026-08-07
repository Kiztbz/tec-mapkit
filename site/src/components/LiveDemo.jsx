import { useState } from 'react';
// The actual point of this component: these imports come from the real,
// installed npm package (declared in package.json and resolved through the
// workspace), not from packages/mapkit/src. Everything below renders exactly
// the way it would in any project that ran `npm install tec-mapkit`.
//
// Note what is *not* imported here: maplibre-gl, and any map data. The engine
// imports the peer dependency itself and ships its own basemap, districts and
// business listings, so this page exercises the same zero-setup path the
// install instructions promise.
import { MapCanvas, useMapEngine } from 'tec-mapkit/react';
import { formatDistance, formatDuration } from 'tec-mapkit';

const SNIPPET = `import { MapCanvas } from 'tec-mapkit/react';

<MapCanvas
  directions
  onMarkerClick={(m) => setSelected(m)}
  onRouteChange={(r) => setEta(r)}
/>

// No basemap, no markers, no data fetch, no API key.
// The campus map, its districts and its listings all
// ship inside the package — pick two places in the
// panel and it routes between them.`;

export default function LiveDemo() {
  const { engine, onReady, region } = useMapEngine();
  const [clicked, setClicked] = useState(null);
  const [route, setRoute] = useState(null);
  const [error, setError] = useState(null);

  return (
    <section id="demo" className="demo-section">
      <div className="demo-heading">
        <div className="eyebrow">live demo</div>
        <h2>This map is imported, not embedded.</h2>
        <p>
          The panel below is a real <code>{'<MapCanvas />'}</code> from the published package —
          the campus basemap, its districts, its business listings and the directions between
          them all came in with <code>npm install tec-mapkit</code>. This site fetches no
          GeoJSON and holds no map data of its own.
        </p>
      </div>

      <div className="demo-layout">
        <div className="demo-wrap">
          {/* MapCanvas fills its parent (height:100%) rather than sizing
              itself — same reason the README calls out everywhere else:
              the parent needs the real, explicit height. */}
          <div className="demo-map">
            <MapCanvas
              style={{ position: 'absolute', inset: 0 }}
              directions
              activeMarkerId={clicked?.id ?? null}
              onMarkerClick={(m) => setClicked(m)}
              onRouteChange={setRoute}
              onReady={onReady}
              onError={(e) => setError(String(e?.message ?? e))}
            />
          </div>
          <div className="region-readout">
            zone: <b>{region ?? 'none'}</b>
          </div>
          {error && <div className="demo-error-banner">{error}</div>}
        </div>

        <div className="demo-panel">
          <div className="live-badge">
            <span className="pulse" aria-hidden="true" />
            live — {engine ? 'mounted from tec-mapkit/react' : 'mounting…'}
          </div>
          <pre className="demo-code"><code>{SNIPPET}</code></pre>
          <div className="marker-click-log">
            {route
              ? <>Route — <b>{formatDistance(route.distanceMeters)}</b> in{' '}
                <b>{formatDuration(route.durationSeconds)}</b> along the campus roads</>
              : clicked
                ? <>Clicked <b>{clicked.label}</b> — category <b>{clicked.category}</b></>
                : 'Click a pin, or pick two places in the directions panel.'}
          </div>
        </div>
      </div>
    </section>
  );
}
