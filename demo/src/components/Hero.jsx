import CopyButton from './CopyButton.jsx';

const INSTALL_CMD = 'npm install tec-mapkit maplibre-gl';

export default function Hero() {
  return (
    <section className="hero">
      <div className="eyebrow">v1.1.0 &nbsp;·&nbsp; MIT-licensed &nbsp;·&nbsp; on npm</div>
      <h1>A dark map<br />that's <span className="accent">yours to own</span>.</h1>
      <p className="tagline">
        Embeddable vector map for the web. Ships as one npm package — and it ships with a
        real map already in it, so <code>{'<MapCanvas />'}</code> renders something the
        moment it's installed. Point it at your own GeoJSON when you're ready, style it with
        your own palette, keep your data on your own infrastructure.
      </p>
      <div className="install">
        <code>{INSTALL_CMD}</code>
        <CopyButton text={INSTALL_CMD} />
      </div>
    </section>
  );
}
