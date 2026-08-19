const SNIPPET = `import { MapCanvas } from 'tec-mapkit/react';

// That's it. The campus map, its districts, its
// listings and the directions between them all ship
// inside the package. The parent needs a height.
<div style={{ height: '100vh' }}>
  <MapCanvas apiKey={process.env.MAPKIT_KEY} directions />
</div>`;

export default function Quickstart() {
  return (
    <section id="install" className="quickstart">
      <div className="eyebrow">the road in</div>
      <h2>Three steps to the vale</h2>

      <div className="code-group">
        <div className="code-label">1. Install</div>
        <pre><code>npm install tec-mapkit maplibre-gl</code></pre>
      </div>

      <div className="code-group">
        <div className="code-label">2. Import MapLibre's CSS once</div>
        <pre><code>import 'maplibre-gl/dist/maplibre-gl.css';</code></pre>
      </div>

      <div className="code-group">
        <div className="code-label">3. Drop in the map, with your key</div>
        <pre><code>{SNIPPET}</code></pre>
      </div>

      <p className="quickstart-note">
        This page is that same three-step install, running for real — see the demo above and{' '}
        <a href="https://github.com/Kiztbz/tec-mapkit/tree/main/site" rel="noopener">its source</a>.
        Everything the map can do — markers, zones, routing, theming, events —{' '}
        <a href="#docs">is documented below</a>.
      </p>
    </section>
  );
}
