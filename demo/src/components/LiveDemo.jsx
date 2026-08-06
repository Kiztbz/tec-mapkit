import { useState } from 'react';
// The actual point of this component: these two imports come from the real,
// installed npm package (see package.json — "tec-mapkit": "file:.."), not
// from this repo's ../src. Everything below renders exactly the way it would
// in any other project that ran `npm install tec-mapkit`.
import { MapCanvas, useMapEngine } from 'tec-mapkit/react';
import maplibregl from 'maplibre-gl';

/*
 * tec-mapkit auto-imports maplibre-gl on its own — see the README's install
 * section. Here it's passed explicitly instead, because this demo lives
 * *inside* the library's own repo (linked via "tec-mapkit": "file:.." rather
 * than a real npm install), which inverts the usual node_modules nesting a
 * consumer would have: the library's own dynamic `import('maplibre-gl')`
 * resolves relative to its real path, one level *up* from this demo's
 * node_modules, not down into it. A normal install — tec-mapkit and
 * maplibre-gl as siblings under the same node_modules — doesn't hit this;
 * this is a quirk of the demo's own plumbing, not of the package.
 */

// Roughly campus-centred, spread out enough to stay legible at the bundled
// basemap's default zoom (11.5). Categories drive both pin colour and the
// glyph tec-mapkit infers from the name — see markers.js in the package.
const SAMPLE_MARKERS = [
  { id: 'academic', lng: 77.958, lat: 30.412, label: 'Academic Block', category: 'College' },
  { id: 'hostel', lng: 77.971, lat: 30.396, label: 'Hostel', category: 'Stay' },
  { id: 'sports', lng: 77.949, lat: 30.393, label: 'Sports Complex', category: 'Gym' },
  { id: 'cafeteria', lng: 77.965, lat: 30.418, label: 'Cafeteria', category: 'Food' },
  { id: 'library', lng: 77.955, lat: 30.401, label: 'Library', category: 'Library' },
];

const SNIPPET = `import { MapCanvas } from 'tec-mapkit/react';

const markers = [
  { id: 'academic', lng: 77.958, lat: 30.412,
    label: 'Academic Block', category: 'College' },
  { id: 'hostel', lng: 77.971, lat: 30.396,
    label: 'Hostel', category: 'Stay' },
  // ...
];

<MapCanvas
  markers={markers}
  activeMarkerId={selectedId}
  onMarkerClick={(m) => setSelectedId(m.id)}
/>

// No basemap, no center, no zoom — those come from the
// bundled campus map. Pass your own \`basemap\` and this
// falls away entirely.`;

export default function LiveDemo() {
  const { engine, onReady, region } = useMapEngine();
  const [clicked, setClicked] = useState(null);
  const [error, setError] = useState(null);

  return (
    <section id="demo" className="demo-section">
      <div className="demo-heading">
        <div className="eyebrow">live demo</div>
        <h2>This map is imported, not embedded.</h2>
        <p>
          The panel below is a real <code>{'<MapCanvas />'}</code> from the published package,
          rendering the campus basemap and zones it ships with. No GeoJSON was fetched by this
          site — the map, the roads, and the four named zones all came in with{' '}
          <code>npm install tec-mapkit</code>.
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
              maplibregl={maplibregl}
              markers={SAMPLE_MARKERS}
              /* The bundled campus map's default zoom (11.5) sits below
               * clustering's minzoom (14) for individual pins — five markers
               * would render as one cluster circle a visitor has to zoom
               * into before ever seeing a click payload. Five pins is small
               * enough that clustering isn't the point of this demo. */
              clustering={false}
              activeMarkerId={clicked?.id ?? null}
              onMarkerClick={(m) => setClicked(m)}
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
            {clicked
              ? <>Clicked <b>{clicked.label}</b> — category <b>{clicked.category}</b></>
              : 'Click a pin above to see the click payload tec-mapkit hands back.'}
          </div>
        </div>
      </div>
    </section>
  );
}
