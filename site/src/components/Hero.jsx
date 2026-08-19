import CopyButton from './CopyButton.jsx';
// Read from the package it's advertising rather than hand-maintained here —
// a version badge that silently lags a release is worse than none.
import { version } from 'tec-mapkit/package.json';

const INSTALL_CMD = 'npm install tec-mapkit maplibre-gl';

export default function Hero() {
  return (
    <section className="hero">
      <div className="eyebrow">
        v{version} &nbsp;·&nbsp; Strings of Eternity &nbsp;·&nbsp; on npm
      </div>
      <h1>Home beyond<br />the <span className="accent">vale</span></h1>
      <p className="tagline">
        The whole valley, in one npm install — the land itself, its districts and lantern-lit
        listings, the old walking routes, and the side-quests waiting at the places worth
        standing in. One key, and the map is yours. Nothing to host, nothing to fetch, no
        tile bill.
      </p>
      <div className="install">
        <code>{INSTALL_CMD}</code>
        <CopyButton text={INSTALL_CMD} />
      </div>
    </section>
  );
}
