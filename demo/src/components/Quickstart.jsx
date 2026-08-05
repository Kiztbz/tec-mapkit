const SNIPPET = `import { MapCanvas } from 'tec-mapkit/react';

// That's it — no basemap, no data fetch. This renders
// the bundled campus map. Point \`basemap\` at your own
// GeoJSON whenever you're ready to replace it.
<MapCanvas markers={[]} />`;

export default function Quickstart() {
  return (
    <section id="docs" className="quickstart">
      <div className="eyebrow">get started</div>
      <h2>Two lines of setup.</h2>

      <div className="code-group">
        <div className="code-label">1. Install</div>
        <pre><code>npm install tec-mapkit maplibre-gl</code></pre>
      </div>

      <div className="code-group">
        <div className="code-label">2. Import MapLibre's CSS once</div>
        <pre><code>import 'maplibre-gl/dist/maplibre-gl.css';</code></pre>
      </div>

      <div className="code-group">
        <div className="code-label">3. Drop in the map</div>
        <pre><code>{SNIPPET}</code></pre>
      </div>

      <p className="quickstart-note">
        This page is that same three-step install, running for real — see the demo above and{' '}
        <a href="https://github.com/Kiztbz/tec-mapkit/tree/main/demo" rel="noopener">its source</a>.
        Full documentation — marker API, routing, theming, remote server — lives in the{' '}
        <a href="https://github.com/Kiztbz/tec-mapkit#readme" rel="noopener">README</a>.
      </p>
    </section>
  );
}
