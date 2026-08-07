import CopyButton from './CopyButton.jsx';
// Read from the package it's advertising rather than hand-maintained here —
// a version badge that silently lags a release is worse than none.
import { version } from 'tec-mapkit/package.json';

const INSTALL_CMD = 'npm install tec-mapkit maplibre-gl';

export default function Hero() {
  return (
    <section className="hero">
      <div className="eyebrow">v{version} &nbsp;·&nbsp; MIT-licensed &nbsp;·&nbsp; on npm</div>
      <h1>The campus map,<br /><span className="accent">already inside</span>.</h1>
      <p className="tagline">
        One npm install and you have the map — the basemap, its districts, its listings, and
        directions between them. <code>{'<MapCanvas />'}</code> with zero props renders all
        of it. No API key, no tile server, no GeoJSON to supply, nothing to configure.
      </p>
      <div className="install">
        <code>{INSTALL_CMD}</code>
        <CopyButton text={INSTALL_CMD} />
      </div>
    </section>
  );
}
