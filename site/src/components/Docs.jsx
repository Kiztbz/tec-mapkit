import CopyButton from './CopyButton.jsx';

/**
 * The reference section of the landing page: everything the package does,
 * how to call it, and how to get it into an existing app.
 *
 * Content is data-driven so the sub-nav can be derived from the same source
 * that renders the body — a nav link pointing at a heading that no longer
 * exists is the usual way a hand-maintained docs index rots.
 */

function Code({ children }) {
  return (
    <div className="doc-code">
      <pre><code>{children}</code></pre>
      <CopyButton text={children} label="Copy code sample" />
    </div>
  );
}

function Table({ head, rows }) {
  return (
    <div className="doc-table-wrap">
      <table className="doc-table">
        <thead>
          <tr>{head.map((h) => <th key={h}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cell, i) => (
                <td key={i}>{i === 0 ? <code>{cell}</code> : cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const GROUPS = [
  {
    id: 'integrate',
    label: 'Integrate',
    blocks: [
      {
        id: 'setup',
        title: 'Install and render',
        lead: (
          <>
            One npm install, one CSS import, one component. MapLibre is a peer dependency —
            the engine finds it via the <code>maplibregl</code> prop, then{' '}
            <code>window.maplibregl</code>, then the package itself.
          </>
        ),
        code: `npm install tec-mapkit maplibre-gl`,
        code2: `import 'maplibre-gl/dist/maplibre-gl.css';
import { MapCanvas } from 'tec-mapkit/react';

export default function Map() {
  // The map fills its parent — the parent needs a height.
  return (
    <div style={{ height: '100vh' }}>
      <MapCanvas apiKey={process.env.MAPKIT_KEY} directions />
    </div>
  );
}`,
        note: (
          <>
            <b>One prop, and the whole map renders</b> — basemap, districts, listings and
            directions. Nothing else to fetch or host. The key is the only requirement: without
            a valid one the map renders nothing and downloads no data. If you skip the CSS
            import the engine injects a minimal fallback so the controls still land in the
            corners, but importing it properly is the right move.
          </>
        ),
      },
      {
        id: 'keys',
        title: 'Keys',
        lead: (
          <>
            A key is a signed token naming your organisation, its licensed domains and its
            expiry. It's verified in the browser with no call to us, so your map works offline,
            behind a firewall, and doesn't go down when we do.
          </>
        ),
        code: `<MapCanvas apiKey="mk_live_…" />

// Check one yourself — to fail a build early, or show your own message.
import { verifyLicense } from 'tec-mapkit';
const { customer, expires, domains } = await verifyLicense(key);`,
        table: {
          head: ['error code', 'means'],
          rows: [
            ['missing', 'No apiKey was passed'],
            ['malformed', "Not a key — wrong prefix or truncated"],
            ['invalid', 'Signature failed — not issued by us, or edited'],
            ['expired', "Past the key's expiry date; renew it"],
            ['domain', 'Valid key, but not licensed for this hostname'],
            ['no-crypto', 'WebCrypto unavailable — usually plain HTTP instead of HTTPS'],
          ],
        },
        note: (
          <>
            Keys are safe to ship in your bundle, like any publishable token — editing one to
            extend its term or add a domain breaks its signature. <code>localhost</code> always
            passes the domain check, so developing against a production key just works.
          </>
        ),
      },
      {
        id: 'scope',
        title: 'What it renders',
        lead: (
          <>
            This package ships <b>one map</b>. The data is the product: the campus geometry,
            the districts and listings curated through the admin tool, and the road network
            directions run over. Props control how that map looks and behaves — not what it
            draws.
          </>
        ),
        code: `// Ignored, with a warning. There is no basemap, zones,
// markers, roadNetwork or mapStyle prop.
<MapCanvas basemap="/mine.geojson" />

// This is the API: appearance, camera, behaviour.
<MapCanvas palette="daylight" zoom={15} directions districts={false} />`,
        note: (
          <>
            If you need a map that renders arbitrary GeoJSON, this is the wrong package —
            that's a different product with different licensing and support questions
            attached.
          </>
        ),
      },
      {
        id: 'vanilla',
        title: 'Without React',
        lead: (
          <>
            The core is framework-agnostic. <code>tec-mapkit/react</code> is a thin binding over{' '}
            <code>MapEngine</code> — skip it and you carry no React overhead at all.
          </>
        ),
        code: `import { MapEngine } from 'tec-mapkit';
import maplibregl from 'maplibre-gl';

const engine = new MapEngine({
  container: document.getElementById('map'),
  apiKey: 'mk_live_…',
  maplibregl,
  palette: 'slate',
});

await engine.mount();               // resolves once the style is loaded

engine.on('marker:click', m => console.log(m.id, m.meta));
engine.showRoute([77.9689, 30.4078], [77.9700, 30.4150]);
engine.destroy();                   // tears down listeners + geolocation watch`,
      },
      {
        id: 'ssr',
        title: 'Next.js and SSR',
        lead: (
          <>
            Safe to server-render. MapLibre is only ever pulled in by a dynamic{' '}
            <code>import()</code> inside a browser-only effect, so the module graph stays clean
            on the server and the container renders empty until the client takes over. Mark the
            component <code>'use client'</code> since it uses hooks.
          </>
        ),
        code: `'use client';
import { MapCanvas } from 'tec-mapkit/react';

export default function CampusMap() {
  return (
    <div style={{ height: 600 }}>
      <MapCanvas apiKey={process.env.NEXT_PUBLIC_MAPKIT_KEY} />
    </div>
  );
}`,
      },
      {
        id: 'hook',
        title: 'Reaching the engine from React',
        lead: (
          <>
            <code>useMapEngine()</code> wires the imperative handle, live camera position, and
            current region into state for you.
          </>
        ),
        code: `import { MapCanvas, useMapEngine } from 'tec-mapkit/react';

const { engine, onReady, view, region } = useMapEngine();

<MapCanvas onReady={onReady} />
<button onClick={() => engine?.flyTo({ center: [77.96, 30.41], zoom: 16 })}>
  Jump to campus
</button>
<p>{region ?? 'off-campus'} — zoom {view?.zoom.toFixed(1)}</p>`,
      },
    ],
  },
  {
    id: 'data',
    label: 'Data',
    blocks: [
      {
        id: 'layers',
        title: 'The shipped layers',
        lead: (
          <>
            Three layers come with the package: the basemap, the districts drawn over it, and
            the business listings as clickable pins. Each of the overlays can be switched off.
          </>
        ),
        table: {
          head: ['layer', 'what it is'],
          rows: [
            ['basemap', 'Campus roads, landuse and water — a real OSM extract, ~320 KB'],
            ['districts', 'Named areas with hover, click and "which one am I in"'],
            ['businesses', 'Listings with category icons, clickable for their full record'],
            ['trails', 'Trek routes, dashed and coloured by difficulty'],
            ['quests', 'Geofences that unlock when you stand inside them'],
          ],
        },
        code: `<MapCanvas apiKey={key} districts={false} />   // no district overlay
<MapCanvas apiKey={key} trails={false} />      // no trek routes
<MapCanvas apiKey={key} quests={false} />      // no side-quests`,
      },
      {
        id: 'markers',
        title: 'Listings and clustering',
        lead: (
          <>
            Pins are drawn to a canvas at runtime and registered per category — no sprite sheet
            to build or host. Clicking one hands back its whole record, including any field the
            map itself doesn't use.
          </>
        ),
        code: `<MapCanvas
  activeMarkerId={selected}
  onMarkerClick={m => {
    setSelected(m.id);
    console.log(m.label, m.category, m.meta); // meta: address, phone, rating…
  }}
/>`,
        note: (
          <>
            Clustering is off by default so a curated handful of pins is always visible —
            switching it on hides individual pins below <code>clusterMaxZoom</code>, which is
            rarely what you want at this scale.
          </>
        ),
      },
      {
        id: 'zones',
        title: 'Districts and regions',
        lead: (
          <>
            The district overlay has hover states, click events, and a running answer to "which
            district is the map centred on". Colours come from each district's own data, so they
            theme themselves per-feature.
          </>
        ),
        code: `<MapCanvas
  zonesVisible={showDistricts}
  onZoneClick={props => console.log(props.name)}
  onRegionChange={r => setRegion(r?.name ?? null)}
/>`,
      },
      {
        id: 'bundled',
        title: 'Reading the data',
        lead: (
          <>
            <code>tec-mapkit/campus</code> exposes what ships — for listing places, or testing a
            point against the covered area. You can read it; you don't need to pass it anywhere,
            and the public API won't accept it if you try.
          </>
        ),
        code: `import {
  campusBasemap, campusDistricts, campusBusinesses,
  CAMPUS_BOUNDS, CAMPUS_VIEW,
} from 'tec-mapkit/campus';`,
        note: (
          <>
            It's a separate lazy chunk behind a dynamic <code>import()</code>, so it isn't
            fetched until a map actually mounts.
          </>
        ),
      },
      {
        id: 'trails',
        title: 'Trek trails',
        lead: (
          <>
            Trail routes ship alongside the listings, drawn dashed and coloured by difficulty
            so they never read as roads. Length is measured from the geometry at build time —
            it can't drift from the line it describes.
          </>
        ),
        code: `engine.getTrails();
// [{ id, name, difficulty, distanceMeters, geometry }, …]

engine.showTrail('bidholi-ridge-loop');   // frames it
engine.setTrailsVisible(false);

<MapCanvas apiKey={key} onTrailClick={t => setTrail(t)} />`,
      },
      {
        id: 'quests',
        title: 'Geofenced side-quests',
        lead: (
          <>
            A quest is a point, a radius, and something to say when someone stands inside it.
            <code>watchQuests</code> starts a high-accuracy position watch and unlocks them as
            they're reached.
          </>
        ),
        code: `<MapCanvas apiKey={key} watchQuests onQuestEnter={q => celebrate(q.reward)} />

engine.startQuests();                 // watch the device position
engine.updatePosition([lng, lat]);    // or drive it from a position you have
engine.getQuests();                   // each flagged with \`active\`
engine.resetQuests();`,
        note: (
          <>
            Entering uses the radius; leaving needs 25% beyond it. Without that dead band a GPS
            fix wandering at the boundary — which is what real fixes do while standing still —
            fires and unfires the quest repeatedly. A radius under 20m is rejected at build
            time for the same reason: it's smaller than the error that has to land inside it.
          </>
        ),
      },
      {
        id: 'partners',
        title: 'Partner actions',
        lead: (
          <>
            A listing's category decides the call-to-action on its card: scooter rentals get
            <b> Book on Rentie</b>, restaurants and cafés get <b>Order Now</b> on Owlit.
            Anything else gets no button, which beats an irrelevant one.
          </>
        ),
        table: {
          head: ['category contains', 'button'],
          rows: [
            ['scooty, scooter, rental, bike…', 'Book on Rentie'],
            ['restaurant, cafe, canteen, dhaba…', 'Order Now (Owlit)'],
            ['anything else', 'none'],
          ],
        },
        code: `// Per-listing links win; otherwise a per-partner template is used.
{ "id": "zippy", "category": "Scooty Rental",
  "rentieUrl": "https://rentie.in/p/zippy" }

import { partnerAction, DEFAULT_PARTNERS } from 'tec-mapkit';
partnerAction(listing);   // { id, label, href } | null

<MapCanvas apiKey={key} partners={[...DEFAULT_PARTNERS, myPartner]} />`,
        note: (
          <>
            Matching is substring-based and case-insensitive on purpose — "Scooty", "Scooter
            Rental" and "Two-Wheeler Rentals" are the same thing to whoever typed them, and an
            exact-match table would silently drop the button on a listing that looks correct.
          </>
        ),
      },
      {
        id: 'authoring',
        title: 'Authoring the data',
        lead: (
          <>
            The bundled overlays come from <code>data/*.json</code>, edited through a local-only
            admin app in the monorepo — draw a district by clicking points on the map, place a
            business by clicking where it sits. It writes straight to disk and is never
            published or deployed.
          </>
        ),
        code: `npm run admin                  # draw districts, place businesses
node scripts/gen-overlays.mjs  # bake data/*.json into the shipped bundle`,
        note: (
          <>
            The regeneration step is deliberately manual — nothing rebuilds the bundle
            automatically, so an editing session only ships when you say it does.
          </>
        ),
      },
    ],
  },
  {
    id: 'behaviour',
    label: 'Behaviour',
    blocks: [
      {
        id: 'events',
        title: 'Events',
        lead: (
          <>
            Every event is available imperatively via <code>engine.on()</code> (which returns an
            unsubscribe function) and as an <code>on*</code> prop on <code>{'<MapCanvas>'}</code>.
          </>
        ),
        table: {
          head: ['event', 'fires when'],
          rows: [
            ['ready', 'The style has loaded and layers are installed'],
            ['move', 'The camera moves — gives { lng, lat, zoom }'],
            ['marker:click', 'A pin is clicked — id, label, category, lngLat, meta'],
            ['cluster:click', 'A cluster is clicked — count + lngLat (also zooms to expand)'],
            ['zone:click', "A district is clicked — its properties"],
            ['zone:enter', 'The pointer moves onto a district'],
            ['region:change', 'The district under the map centre changes'],
            ['route:change', 'A route is drawn, or cleared (null)'],
            ['trail:click', 'A trek trail is clicked'],
            ['quest:enter', 'The device crosses into a quest geofence'],
            ['quest:leave', 'It crosses back out, past the dead band'],
            ['locate', 'A geolocation fix arrives — lng, lat, accuracy'],
            ['error', 'Anything fails, including MapLibre-internal style errors'],
          ],
        },
        code: `const off = engine.on('marker:click', m => console.log(m.id, m.meta));
off(); // unsubscribe`,
      },
      {
        id: 'camera',
        title: 'Camera control',
        lead: <>Thin, predictable wrappers over MapLibre's own camera, with sane defaults baked in.</>,
        table: {
          head: ['method', 'purpose'],
          rows: [
            ['flyTo(opts) / easeTo(opts)', 'Animated camera moves'],
            ['fitBounds(bounds, opts)', 'Frame a bounding box — 60px padding by default'],
            ['zoomIn() / zoomOut()', 'One step, 300ms'],
            ['recenter(center?, zoom?)', 'Back to the configured framing'],
            ['getView()', 'Current { lng, lat, zoom }'],
            ['getRegion()', 'Name of the zone under the map centre, or null'],
          ],
        },
        code: `engine.fitBounds(boundsOf(districts.features));
engine.flyTo({ center: [77.96, 30.41], zoom: 16, duration: 900 });`,
      },
      {
        id: 'geolocation',
        title: 'Device location',
        lead: (
          <>
            Watches the device position and drops a pulsing dot, flying to the first fix. Pass
            your own <code>element</code> to replace the marker entirely.
          </>
        ),
        code: `engine.on('locate', ({ lng, lat, accuracy }) => console.log(lng, lat, accuracy));
engine.startLocate({ fly: true });
engine.stopLocate();`,
      },
      {
        id: 'theming',
        title: 'Theming',
        lead: (
          <>
            Three palettes ship — <code>midnight</code> (default), <code>slate</code>,{' '}
            <code>daylight</code>. Pass a name, or your own token bag with the same keys.
          </>
        ),
        code: `import { createMapStyle, PALETTES } from 'tec-mapkit';

const style = createMapStyle({
  palette: { ...PALETTES.midnight, motorway: '#ff2e88' },
  basemap: '/map.geojson',
});

<MapCanvas mapStyle={style} />`,
        note: (
          <>
            The container's CSS is <code>style</code>; a full MapLibre style spec is{' '}
            <code>mapStyle</code>. Deliberately separate names — passing CSS where a style spec is
            expected produces a map that silently never finishes loading.
          </>
        ),
      },
    ],
  },
  {
    id: 'routing',
    label: 'Directions',
    blocks: [
      {
        id: 'panel',
        title: 'The directions panel',
        lead: (
          <>
            <code>directions</code> ships a working UI: pick two of the map's own places from the
            dropdowns, or drop a pin anywhere, and the route is drawn with its distance and
            duration. No wiring, no endpoints to configure.
          </>
        ),
        code: `<MapCanvas directions onRouteChange={r => setEta(r?.durationSeconds)} />`,
        note: (
          <>
            Panning is disabled while you're placing a pin. MapLibre only fires a click when the
            pointer barely moves, so a drag mid-placement would otherwise swallow it silently —
            the same trap the admin tool hit.
          </>
        ),
      },
      {
        id: 'route',
        title: 'Routing directly',
        lead: (
          <>
            Dijkstra over the shipped road network, weighted by estimated travel time per road
            class — so it will pick a longer path on a faster road when that's genuinely quicker.
            Endpoints snap to the nearest road. No setup: the basemap <i>is</i> the network.
          </>
        ),
        code: `engine.getLocations();
// [{ id, name, kind: 'business' | 'district', lng, lat }, …]

engine.showRoute([77.9689, 30.4078], [77.9700, 30.4150]);
// { distanceMeters, durationSeconds, path, snappedFrom, snappedTo }

engine.route(from, to);   // same computation, draws nothing
engine.clearRoute();`,
        note: (
          <>
            Returns <code>null</code> if either endpoint is implausibly far from any road
            (<code>maxSnapMeters</code>, default 500m) or the two aren't connected — and clears
            any previously drawn route, so the map never shows a stale path beside a failed
            lookup.
          </>
        ),
      },
      {
        id: 'estimate',
        title: 'Straight-line estimates',
        lead: (
          <>
            Always available, no road geometry required. Use it for a rough "how far" figure, not
            for directions.
          </>
        ),
        code: `import { estimateTravel, formatDistance, formatDuration } from 'tec-mapkit';

const { distanceMeters, durationSeconds } = estimateTravel(from, to, { mode: 'driving' });
formatDistance(distanceMeters);   // "2.1 km"
formatDuration(durationSeconds);  // "5 min"`,
        note: (
          <>
            <code>mode</code> is <code>walking</code> | <code>cycling</code> |{' '}
            <code>driving</code> | <code>transit</code>, each a flat assumed speed.
          </>
        ),
      },
      {
        id: 'route-events',
        title: 'Reacting to routes',
        lead: (
          <>
            <code>route:change</code> fires with the result whenever a route is drawn, and with{' '}
            <code>null</code> when it's cleared — whether that came from the panel or from{' '}
            <code>showRoute()</code>.
          </>
        ),
        code: `engine.on('route:change', (route) => {
  if (!route) return setEta(null);
  setEta(formatDuration(route.durationSeconds));
});

// Or as a prop:
<MapCanvas directions onRouteChange={setRoute} />`,
        note: (
          <>
            The graph is built once, lazily, on the first route request and cached after —
            roughly 40ms on the shipped extract, then ~2ms per query.
          </>
        ),
      },
      {
        id: 'geo',
        title: 'Geometry helpers',
        lead: <>The primitives the engine uses internally, exported because they're useful on their own.</>,
        table: {
          head: ['function', 'returns'],
          rows: [
            ['pointInPolygon(point, ring)', 'Boolean — ray-casting hit test'],
            ['featureAtPoint(point, features)', 'The first feature containing the point, or null'],
            ['boundsOf(features, pad?)', 'Bounding box across a feature set'],
            ['haversineDistance(a, b)', 'Great-circle distance in metres'],
            ['pathLength(coords)', 'Summed distance along a polyline'],
            ['formatDistance(m) / formatDuration(s)', 'Human strings — "2.1 km", "5 min"'],
          ],
        },
      },
    ],
  },
];

export default function Docs() {
  return (
    <section id="docs" className="docs">
      <div className="eyebrow">the survey</div>
      <h2>The whole survey</h2>
        <p className="docs-lead">
        The campus map as an npm package: the basemap, its districts, its business listings and
        the directions between them all ship inside. A framework-agnostic engine with an
        optional React binding — and nothing to fetch, configure or supply.
      </p>

      <nav className="docs-nav" aria-label="Documentation sections">
        {GROUPS.map((g) => (
          <div className="docs-nav-group" key={g.id}>
            <span className="docs-nav-label">{g.label}</span>
            {g.blocks.map((b) => (
              <a href={`#${b.id}`} key={b.id}>{b.title}</a>
            ))}
          </div>
        ))}
      </nav>

      {GROUPS.map((g) => (
        <div className="docs-group" key={g.id}>
          <h3 className="docs-group-title">{g.label}</h3>
          {g.blocks.map((b) => (
            <article className="doc-block" id={b.id} key={b.id}>
              <h4>{b.title}</h4>
              {b.lead && <p>{b.lead}</p>}
              {b.table && <Table head={b.table.head} rows={b.table.rows} />}
              {b.code && <Code>{b.code}</Code>}
              {b.code2 && <Code>{b.code2}</Code>}
              {b.note && <p className="doc-note">{b.note}</p>}
            </article>
          ))}
        </div>
      ))}

      <p className="docs-footnote">
        Full API reference, including the hosted-server option and attribution/licensing notes,
        lives in the{' '}
        <a href="https://github.com/Kiztbz/tec-mapkit/tree/main/packages/mapkit#readme" rel="noopener">
          package README
        </a>.
      </p>
    </section>
  );
}
